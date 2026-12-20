using System.Text;
using ClosedXML.Excel;
using InvitationPlatform.Infrastructure.Guests;
using InvitationPlatform.Infrastructure.Media;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Metadata.Profiles.Exif;
using SixLabors.ImageSharp.PixelFormats;

namespace InvitationPlatform.Api.Tests;

public class MediaSanitizerTests
{
    private static MemoryStream JpegWithGps(int width = 64, int height = 48)
    {
        using var image = new Image<Rgba32>(width, height, new Rgba32(200, 100, 50));
        var exif = new ExifProfile();
        exif.SetValue(ExifTag.GPSLatitudeRef, "N");
        exif.SetValue(ExifTag.GPSLatitude,
            [new Rational(37, 1), new Rational(58, 1), new Rational(0, 1)]);
        exif.SetValue(ExifTag.Make, "TestCam");
        image.Metadata.ExifProfile = exif; // an empty profile is refused, so attach it once filled
        var ms = new MemoryStream();
        image.SaveAsJpeg(ms);
        ms.Position = 0;
        return ms;
    }

    [Fact]
    public async Task Jpeg_IsReencoded_WithoutExifOrGps()
    {
        using var input = JpegWithGps();
        using (var check = Image.Load(input)) Assert.NotNull(check.Metadata.ExifProfile); // precondition
        input.Position = 0;

        var clean = await MediaSanitizer.SanitizeImageAsync(input);

        Assert.Equal(".jpg", clean.Extension);
        using var output = Image.Load(clean.Content);
        Assert.Null(output.Metadata.ExifProfile);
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
