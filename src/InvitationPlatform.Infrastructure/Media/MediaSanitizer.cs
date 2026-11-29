using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Formats.Png;
using SixLabors.ImageSharp.Formats.Webp;
using SixLabors.ImageSharp.Processing;

namespace InvitationPlatform.Infrastructure.Media;

/// <summary>The real type of an uploaded file, read from its first bytes.</summary>
public enum SniffedType
{
    Unknown,
    Jpeg,
    Png,
    Webp,
    Pdf,
    Mp4,
    Webm,
    Mp3,
    Wav
}

public sealed class MediaRejectedException(string message) : Exception(message);

/// <summary>A cleaned image ready to store.</summary>
public sealed record SanitizedImage(MemoryStream Content, string Extension, string ContentType, int Width, int Height);

/// <summary>
/// Upload hygiene (backlog §2.5). Never trust the browser's Content-Type or file name:
/// the type is taken from the file's magic bytes, and every image is decoded and
/// re-encoded, which drops EXIF (including GPS location), XMP, IPTC and anything hidden after
/// the image data.
/// </summary>
public static class MediaSanitizer
{
    /// <summary>Longest side kept for originals. Larger photos are scaled down.</summary>
    public const int MaxStoredDimension = 2560;

    /// <summary>Decode limit: refuse "pixel bombs" before they reach memory.</summary>
    public const long MaxDecodePixels = 50_000_000;

    public static SniffedType Sniff(ReadOnlySpan<byte> h)
    {
        if (h.Length >= 3 && h[0] == 0xFF && h[1] == 0xD8 && h[2] == 0xFF) return SniffedType.Jpeg;
        if (h.Length >= 8 && h[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return SniffedType.Png;
        if (h.Length >= 12 && h[..4].SequenceEqual("RIFF"u8) && h[8..12].SequenceEqual("WEBP"u8)) return SniffedType.Webp;
        if (h.Length >= 12 && h[..4].SequenceEqual("RIFF"u8) && h[8..12].SequenceEqual("WAVE"u8)) return SniffedType.Wav;
        if (h.Length >= 5 && h[..5].SequenceEqual("%PDF-"u8)) return SniffedType.Pdf;
        if (h.Length >= 8 && h[4..8].SequenceEqual("ftyp"u8)) return SniffedType.Mp4; // MP4 and QuickTime
        if (h.Length >= 4 && h[0] == 0x1A && h[1] == 0x45 && h[2] == 0xDF && h[3] == 0xA3) return SniffedType.Webm;
        if (h.Length >= 3 && h[..3].SequenceEqual("ID3"u8)) return SniffedType.Mp3;
        if (h.Length >= 2 && h[0] == 0xFF && (h[1] & 0xE0) == 0xE0) return SniffedType.Mp3; // MPEG frame sync
        return SniffedType.Unknown;
    }

    public static async Task<SniffedType> SniffAsync(Stream stream, CancellationToken ct = default)
    {
        var buffer = new byte[16];
        var read = 0;
        while (read < buffer.Length)
        {
            var n = await stream.ReadAsync(buffer.AsMemory(read), ct);
            if (n == 0) break;
            read += n;
        }
        if (stream.CanSeek) stream.Position = 0;
        return Sniff(buffer.AsSpan(0, read));
    }

    public static bool IsImage(SniffedType t) => t is SniffedType.Jpeg or SniffedType.Png or SniffedType.Webp;

    /// <summary>
    /// Decode, auto-rotate, scale down to <see cref="MaxStoredDimension"/>, strip all metadata and
    /// re-encode in the same format (PNG and WebP keep transparency).
    /// </summary>
    public static async Task<SanitizedImage> SanitizeImageAsync(Stream input, CancellationToken ct = default)
    {
        var buffered = await BufferAsync(input, ct);
        var type = Sniff(buffered.GetBuffer().AsSpan(0, (int)Math.Min(16, buffered.Length)));
        if (!IsImage(type))
            throw new MediaRejectedException("The file is not a JPEG, PNG or WebP image.");

        ImageInfo info;
        try { info = await Image.IdentifyAsync(buffered, ct); }
        catch (Exception ex) when (ex is UnknownImageFormatException or InvalidImageContentException or ImageFormatException)
        {
            throw new MediaRejectedException("The image is damaged or not a real image.");
        }
        if ((long)info.Width * info.Height > MaxDecodePixels)
            throw new MediaRejectedException("The image has too many pixels (max 50 megapixels).");
        buffered.Position = 0;

        Image image;
        try { image = await Image.LoadAsync(new DecoderOptions(), buffered, ct); }
        catch (Exception ex) when (ex is UnknownImageFormatException or InvalidImageContentException or ImageFormatException)
        {
            throw new MediaRejectedException("The image is damaged or not a real image.");
        }

        using (image)
        {
            // Apply the camera's rotation before dropping EXIF, or portrait photos turn sideways.
            image.Mutate(x => x.AutoOrient());
            if (image.Width > MaxStoredDimension || image.Height > MaxStoredDimension)
            {
                image.Mutate(x => x.Resize(new ResizeOptions
                {
                    Mode = ResizeMode.Max,
                    Size = new Size(MaxStoredDimension, MaxStoredDimension)
                }));
            }

            image.Metadata.ExifProfile = null;
            image.Metadata.XmpProfile = null;
            image.Metadata.IptcProfile = null;
            image.Metadata.IccProfile = null;

            var output = new MemoryStream();
            (string ext, string contentType) = type switch
            {
                SniffedType.Png => (".png", "image/png"),
                SniffedType.Webp => (".webp", "image/webp"),
                _ => (".jpg", "image/jpeg")
            };
            switch (type)
            {
                case SniffedType.Png:
                    await image.SaveAsPngAsync(output, new PngEncoder(), ct);
                    break;
                case SniffedType.Webp:
                    await image.SaveAsWebpAsync(output, new WebpEncoder { Quality = 85 }, ct);
                    break;
                default:
                    await image.SaveAsJpegAsync(output, new JpegEncoder { Quality = 85 }, ct);
                    break;
            }
            output.Position = 0;
            return new SanitizedImage(output, ext, contentType, image.Width, image.Height);
        }
    }

    private static async Task<MemoryStream> BufferAsync(Stream input, CancellationToken ct)
    {
        var ms = new MemoryStream();
        await input.CopyToAsync(ms, ct);
        ms.Position = 0;
        return ms;
    }
}
