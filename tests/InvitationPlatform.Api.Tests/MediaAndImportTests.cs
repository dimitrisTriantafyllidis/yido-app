using System.Text;
using ClosedXML.Excel;
using InvitationPlatform.Infrastructure.Guests;
using InvitationPlatform.Infrastructure.Media;
using SkiaSharp;

namespace InvitationPlatform.Api.Tests;

public class MediaSanitizerTests
{
    /// <summary>A photo as a phone saves it: left half red, right half blue, with EXIF (camera, rotation, GPS).</summary>
    private static MemoryStream JpegWithGps(int width = 64, int height = 48, byte orientation = 1)
    {
        using var bitmap = new SKBitmap(width, height, SKColorType.Rgba8888, SKAlphaType.Opaque);
        using (var canvas = new SKCanvas(bitmap))
        using (var blue = new SKPaint { Color = SKColors.Blue })
        {
            canvas.Clear(SKColors.Red);
            canvas.DrawRect(width / 2f, 0, width / 2f, height, blue);
        }
        using var data = bitmap.Encode(SKEncodedImageFormat.Jpeg, 95);
        var jpeg = data.ToArray();

        byte[] exif =
        [
            .. "Exif\0\0"u8, .. "II"u8, 42, 0, 8, 0, 0, 0,
            3, 0, // three tags: camera make (stored at 50), orientation, GPS block (at 58)
            0x0F, 0x01, 2, 0, 8, 0, 0, 0, 50, 0, 0, 0,
            0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0,
            0x25, 0x88, 4, 0, 1, 0, 0, 0, 58, 0, 0, 0,
            0, 0, 0, 0,
            .. "TestCam\0"u8,
            1, 0, 1, 0, 2, 0, 2, 0, 0, 0, (byte)'N', 0, 0, 0, // latitude reference: north
            0, 0, 0, 0
        ];
        var length = exif.Length + 2;
        return new MemoryStream([.. jpeg[..2], 0xFF, 0xE1, (byte)(length >> 8), (byte)length, .. exif, .. jpeg[2..]]);
    }

    private static bool Contains(byte[] file, string text) => file.AsSpan().IndexOf(Encoding.ASCII.GetBytes(text)) >= 0;

    [Fact]
    public async Task Jpeg_IsReencoded_WithoutExifOrGps()
    {
        using var input = JpegWithGps();
        Assert.True(Contains(input.ToArray(), "TestCam")); // precondition

        var clean = await MediaSanitizer.SanitizeImageAsync(input);

        Assert.Equal(".jpg", clean.Extension);
        Assert.False(Contains(clean.Content.ToArray(), "Exif"));
        Assert.False(Contains(clean.Content.ToArray(), "TestCam"));
        using var output = SKBitmap.Decode(clean.Content);
        Assert.Equal((64, 48), (output.Width, output.Height));
    }

    // Where the red half of the stored photo must end up for each EXIF orientation.
    [Theory]
    [InlineData(1, 64, 48, 0.1, 0.5)]
    [InlineData(2, 64, 48, 0.9, 0.5)]
    [InlineData(3, 64, 48, 0.9, 0.5)]
    [InlineData(4, 64, 48, 0.1, 0.5)]
    [InlineData(5, 48, 64, 0.5, 0.1)]
    [InlineData(6, 48, 64, 0.5, 0.1)]
    [InlineData(7, 48, 64, 0.5, 0.9)]
    [InlineData(8, 48, 64, 0.5, 0.9)]
    public async Task PhonePhoto_IsTurnedUpright(byte orientation, int width, int height, double redX, double redY)
    {
        using var input = JpegWithGps(orientation: orientation);
        var clean = await MediaSanitizer.SanitizeImageAsync(input);

        Assert.Equal((width, height), (clean.Width, clean.Height));
        using var output = SKBitmap.Decode(clean.Content);
        var red = output.GetPixel((int)(redX * width), (int)(redY * height));
        var blue = output.GetPixel((int)((1 - redX) * width), (int)((1 - redY) * height));
        Assert.True(red.Red > 200 && red.Blue < 60, $"expected red, got {red}");
        if (redX != 0.5 || redY != 0.5) Assert.True(blue.Blue > 200 && blue.Red < 60, $"expected blue, got {blue}");
    }

    [Theory]
    [InlineData(SKEncodedImageFormat.Png, ".png")]
    [InlineData(SKEncodedImageFormat.Webp, ".webp")]
    public async Task Transparency_IsKept(SKEncodedImageFormat format, string extension)
    {
        using var bitmap = new SKBitmap(3000, 20, SKColorType.Rgba8888, SKAlphaType.Premul);
        bitmap.Erase(SKColors.Transparent);
        using var data = bitmap.Encode(format, 90);
        var clean = await MediaSanitizer.SanitizeImageAsync(new MemoryStream(data.ToArray()));

        Assert.Equal((extension, MediaSanitizer.MaxStoredDimension), (clean.Extension, clean.Width));
        using var output = SKBitmap.Decode(clean.Content);
        Assert.Equal(0, output.GetPixel(5, 5).Alpha);
    }

    [Fact]
    public async Task Thumbnail_IsNarrowWebp()
    {
        using var input = JpegWithGps(1200, 600);
        using var thumb = await MediaSanitizer.CreateThumbnailAsync(input, 400);
        Assert.Equal(SniffedType.Webp, MediaSanitizer.Sniff(thumb.ToArray()));
        using var output = SKBitmap.Decode(thumb);
        Assert.Equal((400, 200), (output.Width, output.Height));
    }

    [Fact]
    public async Task LargeImage_IsScaledDown()
    {
        using var input = JpegWithGps(4000, 1000);
        var clean = await MediaSanitizer.SanitizeImageAsync(input);
        Assert.Equal(MediaSanitizer.MaxStoredDimension, clean.Width);
        Assert.Equal(640, clean.Height);
    }

    [Fact]
    public async Task TextFileRenamedToImage_IsRejected()
    {
        using var fake = new MemoryStream("<script>alert(1)</script>"u8.ToArray());
        await Assert.ThrowsAsync<MediaRejectedException>(() => MediaSanitizer.SanitizeImageAsync(fake));
    }

    [Fact]
    public async Task TruncatedJpeg_IsRejected()
    {
        using var input = JpegWithGps();
        var bytes = input.ToArray()[..20]; // valid magic bytes, broken body
        await Assert.ThrowsAsync<MediaRejectedException>(() => MediaSanitizer.SanitizeImageAsync(new MemoryStream(bytes)));
    }

    [Theory]
    [InlineData(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0 }, SniffedType.Jpeg)]
    [InlineData(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }, SniffedType.Png)]
    [InlineData(new byte[] { 0x25, 0x50, 0x44, 0x46, 0x2D, 0x31 }, SniffedType.Pdf)]
    [InlineData(new byte[] { 0x3C, 0x68, 0x74, 0x6D, 0x6C }, SniffedType.Unknown)]
    public void Sniff_ReadsMagicBytes(byte[] header, SniffedType expected) =>
        Assert.Equal(expected, MediaSanitizer.Sniff(header));
}

public class GuestImportParserTests
{
    private static IReadOnlyList<GuestImportRow> ParseCsv(string csv) =>
        GuestImportParser.Parse(new MemoryStream(Encoding.UTF8.GetBytes(csv)), "guests.csv");

    [Fact]
    public void GreekHeaders_Semicolons_AndQuotes_AreRead()
    {
        var rows = ParseCsv("Όνομα;Επώνυμο;Email;Συνοδοί;Ομάδα\n" +
                            "Μαρία;Παπαδοπούλου;maria@example.com;2;\"Οικογένεια; νύφης\"\n" +
                            "\n" +
                            "Γιώργος;;;0;\n");

        Assert.Equal(2, rows.Count);
        Assert.True(rows[0].IsValid);
        Assert.Equal(("Μαρία", 2, "Οικογένεια; νύφης", 3), (rows[0].FirstName, rows[0].AllowedPlusOnes, rows[0].Group, rows[0].People));
        Assert.Equal(4, rows[1].RowNumber); // blank line skipped, numbers match the spreadsheet
        Assert.True(rows[1].IsValid);
    }

    [Fact]
    public void BadRows_GetErrors_ButDoNotStopTheImport()
    {
        var rows = ParseCsv("FirstName,LastName,Email,PlusOnes\n" +
                            ",Nobody,,\n" +
                            "Anna,K,not-an-email,1\n" +
                            "Nikos,L,nikos@example.com,99\n" +
                            "Eleni,M,eleni@example.com,1\n");

        Assert.Equal([false, false, false, true], rows.Select(r => r.IsValid));
        Assert.Contains("First name is missing.", rows[0].Errors);
    }

    [Fact]
    public void Duplicates_InFileAndOnEvent_AreMarked()
    {
        var rows = ParseCsv("FirstName,Email\nA,a@example.com\nB,A@example.com\nC,c@example.com\n");
        var marked = GuestImportParser.MarkDuplicates(rows, ["c@example.com"]);
        Assert.Equal([true, false, false], marked.Select(r => r.IsValid));
    }

    [Fact]
    public void MissingFirstNameColumn_IsRejected() =>
        Assert.Throws<GuestImportException>(() => ParseCsv("Email,Phone\na@example.com,123\n"));

    [Fact]
    public void Windows1253Csv_IsDecoded()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        var bytes = Encoding.GetEncoding(1253).GetBytes("Όνομα;Επώνυμο\nΕλένη;Κ\n");
        var rows = GuestImportParser.Parse(new MemoryStream(bytes), "guests.csv");
        Assert.Equal("Ελένη", rows.Single().FirstName);
    }

    [Fact]
    public void ExportedWorkbook_CanBeImportedBack()
    {
        using var workbook = new XLWorkbook();
        var sheet = workbook.Worksheets.Add("Guests");
        string[] header = ["FirstName", "LastName", "Email", "Phone", "Group", "CeremonyOnly", "InviteToken", "Tags"];
        for (var i = 0; i < header.Length; i++) sheet.Cell(1, i + 1).Value = header[i];
        sheet.Cell(2, 1).Value = "Kostas";
        sheet.Cell(2, 3).Value = "kostas@example.com";
        sheet.Cell(2, 4).Value = "+30 694 123 4567";
        sheet.Cell(2, 6).Value = true;
        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        ms.Position = 0;

        var row = GuestImportParser.Parse(ms, "guests.xlsx").Single();
        Assert.True(row.IsValid, string.Join(" ", row.Errors));
        Assert.True(row.CeremonyOnly);
        Assert.Equal("kostas@example.com", row.Email);
    }

    [Fact]
    public void UnsupportedExtension_IsRejected() =>
        Assert.Throws<GuestImportException>(() =>
            GuestImportParser.Parse(new MemoryStream([1, 2, 3]), "guests.pdf"));
}
