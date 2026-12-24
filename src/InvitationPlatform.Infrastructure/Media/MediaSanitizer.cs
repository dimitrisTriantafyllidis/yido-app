using SkiaSharp;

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
    /// re-encode in the same format (PNG and WebP keep transparency; animations keep the first frame).
    /// </summary>
    public static async Task<SanitizedImage> SanitizeImageAsync(Stream input, CancellationToken ct = default)
    {
        using var buffered = await BufferAsync(input, ct);
        var type = Sniff(buffered.GetBuffer().AsSpan(0, (int)Math.Min(16, buffered.Length)));
        if (!IsImage(type))
            throw new MediaRejectedException("The file is not a JPEG, PNG or WebP image.");

        using var bitmap = Decode(buffered, MaxStoredDimension, MaxStoredDimension);
        (string ext, string contentType, SKEncodedImageFormat format) = type switch
        {
            SniffedType.Png => (".png", "image/png", SKEncodedImageFormat.Png),
            SniffedType.Webp => (".webp", "image/webp", SKEncodedImageFormat.Webp),
            _ => (".jpg", "image/jpeg", SKEncodedImageFormat.Jpeg)
        };
        return new SanitizedImage(Encode(bitmap, format), ext, contentType, bitmap.Width, bitmap.Height);
    }

    /// <summary>A WebP copy no wider than <paramref name="maxWidth"/>, for galleries.</summary>
    public static async Task<MemoryStream> CreateThumbnailAsync(Stream input, int maxWidth, CancellationToken ct = default)
    {
        using var buffered = await BufferAsync(input, ct);
        using var bitmap = Decode(buffered, maxWidth, int.MaxValue);
        return Encode(bitmap, SKEncodedImageFormat.Webp);
    }

    /// <summary>Pixels only: the metadata of the file is read for its rotation and then left behind.</summary>
    private static SKBitmap Decode(MemoryStream file, int maxWidth, int maxHeight)
    {
        using var data = SKData.CreateCopy(file.GetBuffer().AsSpan(0, (int)file.Length));
        using var codec = SKCodec.Create(data)
            ?? throw new MediaRejectedException("The image is damaged or not a real image.");
        if ((long)codec.Info.Width * codec.Info.Height > MaxDecodePixels)
            throw new MediaRejectedException("The image has too many pixels (max 50 megapixels).");

        // Colours are converted to sRGB, because the original colour profile is not kept.
        using var srgb = SKColorSpace.CreateSrgb();
        var alpha = codec.Info.AlphaType == SKAlphaType.Opaque ? SKAlphaType.Opaque : SKAlphaType.Premul;
        var decoded = new SKBitmap(new SKImageInfo(codec.Info.Width, codec.Info.Height, SKColorType.Rgba8888, alpha, srgb));
        if (codec.GetPixels(decoded.Info, decoded.GetPixels()) != SKCodecResult.Success)
        {
            decoded.Dispose();
            throw new MediaRejectedException("The image is damaged or not a real image.");
        }

        // Apply the camera's rotation, or portrait photos turn sideways once EXIF is gone.
        var origin = codec.EncodedOrigin;
        var turned = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop
            or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        var (uprightWidth, uprightHeight) = turned ? (decoded.Height, decoded.Width) : (decoded.Width, decoded.Height);
        var scale = Math.Min(1.0, Math.Min((double)maxWidth / uprightWidth, (double)maxHeight / uprightHeight));
        if (scale >= 1.0 && origin is SKEncodedOrigin.TopLeft) return decoded;

        using (decoded)
        {
            var width = Math.Max(1, (int)Math.Round(uprightWidth * scale));
            var height = Math.Max(1, (int)Math.Round(uprightHeight * scale));
            var result = new SKBitmap(new SKImageInfo(width, height, SKColorType.Rgba8888, alpha, srgb));
            using var canvas = new SKCanvas(result);
            using var image = SKImage.FromBitmap(decoded);
            canvas.Clear(SKColors.Transparent);
            canvas.Scale((float)width / uprightWidth, (float)height / uprightHeight);
            canvas.Concat(UprightMatrix(origin, decoded.Width, decoded.Height));
            canvas.DrawImage(image, 0, 0, new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));
            return result;
        }
    }

    /// <summary>Maps stored pixels to how the photo should be seen, for each EXIF orientation.</summary>
    private static SKMatrix UprightMatrix(SKEncodedOrigin origin, float w, float h) => origin switch
    {
        SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, w, 0, 1, 0, 0, 0, 1),
        SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, w, 0, -1, h, 0, 0, 1),
        SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, h, 0, 0, 1),
        SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightTop => new SKMatrix(0, -1, h, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, h, -1, 0, w, 0, 0, 1),
        SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, w, 0, 0, 1),
        _ => SKMatrix.Identity
    };

    private static MemoryStream Encode(SKBitmap bitmap, SKEncodedImageFormat format)
    {
        using var data = bitmap.Encode(format, 85)
            ?? throw new InvalidOperationException($"Could not encode the image as {format}.");
        var output = new MemoryStream();
        data.SaveTo(output);
        output.Position = 0;
        return output;
    }

    private static async Task<MemoryStream> BufferAsync(Stream input, CancellationToken ct)
    {
        var ms = new MemoryStream();
        await input.CopyToAsync(ms, ct);
        ms.Position = 0;
        return ms;
    }
}
