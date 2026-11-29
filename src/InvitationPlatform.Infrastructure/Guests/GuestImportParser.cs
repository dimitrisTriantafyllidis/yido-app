using System.Globalization;
using System.Net.Mail;
using System.Text;
using ClosedXML.Excel;

namespace InvitationPlatform.Infrastructure.Guests;

/// <summary>One parsed spreadsheet row, with the problems that stop it from being imported.</summary>
public sealed record GuestImportRow(
    int RowNumber,
    string FirstName,
    string LastName,
    string? Email,
    string? Phone,
    string? Group,
    bool CeremonyOnly,
    int AllowedPlusOnes,
    string? Tags,
    string? Notes,
    IReadOnlyList<string> Errors)
{
    public bool IsValid => Errors.Count == 0;
    public int People => 1 + AllowedPlusOnes;
}

public sealed class GuestImportException(string message) : Exception(message);

/// <summary>
/// Reads a guest list from .xlsx or .csv (backlog §2.6). Columns are matched by header name,
/// in English (the export's own headers) or Greek, in any order. Unknown columns are ignored.
/// </summary>
public static class GuestImportParser
{
    public const int MaxRows = 2000;
    public const long MaxFileBytes = 5 * 1024 * 1024;
    public const int MaxPlusOnes = 10;

    private static readonly Dictionary<string, string> HeaderAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["firstname"] = "first", ["first name"] = "first", ["name"] = "first", ["όνομα"] = "first", ["ονομα"] = "first",
        ["lastname"] = "last", ["last name"] = "last", ["surname"] = "last", ["επώνυμο"] = "last", ["επωνυμο"] = "last",
        ["email"] = "email", ["e-mail"] = "email",
        ["phone"] = "phone", ["mobile"] = "phone", ["τηλέφωνο"] = "phone", ["τηλεφωνο"] = "phone", ["κινητό"] = "phone",
        ["group"] = "group", ["ομάδα"] = "group", ["ομαδα"] = "group", ["οικογένεια"] = "group",
        ["ceremonyonly"] = "ceremony", ["ceremony only"] = "ceremony", ["μόνο τελετή"] = "ceremony", ["μονο τελετη"] = "ceremony",
        ["plusones"] = "plus", ["plus ones"] = "plus", ["companions"] = "plus", ["allowedplusones"] = "plus",
        ["συνοδοί"] = "plus", ["συνοδοι"] = "plus",
        ["tags"] = "tags", ["ετικέτες"] = "tags",
        ["notes"] = "notes", ["σημειώσεις"] = "notes", ["σημειωσεις"] = "notes",
    };

    public static IReadOnlyList<GuestImportRow> Parse(Stream stream, string fileName)
    {
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        var table = ext switch
        {
            ".xlsx" => ReadXlsx(stream),
            ".csv" or ".txt" => ReadCsv(stream),
            _ => throw new GuestImportException("Upload an .xlsx or .csv file.")
        };
        return ToRows(table);
    }

    /// <summary>Marks rows whose email repeats inside the file or matches a guest already on the event.</summary>
    public static IReadOnlyList<GuestImportRow> MarkDuplicates(
        IReadOnlyList<GuestImportRow> rows, IEnumerable<string> existingEmails)
    {
        var existing = new HashSet<string>(existingEmails.Select(e => e.Trim()), StringComparer.OrdinalIgnoreCase);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new List<GuestImportRow>(rows.Count);
        foreach (var row in rows)
        {
            if (string.IsNullOrEmpty(row.Email)) { result.Add(row); continue; }
            var errors = row.Errors.ToList();
            if (existing.Contains(row.Email)) errors.Add("A guest with this email is already on the list.");
            else if (!seen.Add(row.Email)) errors.Add("This email appears more than once in the file.");
            result.Add(row with { Errors = errors });
        }
        return result;
    }

    private static List<string[]> ReadXlsx(Stream stream)
    {
        XLWorkbook workbook;
        try { workbook = new XLWorkbook(stream); }
        catch (Exception) { throw new GuestImportException("The file is not a valid Excel workbook."); }

        using (workbook)
        {
            var sheet = workbook.Worksheets.FirstOrDefault()
                ?? throw new GuestImportException("The workbook has no sheets.");
            var used = sheet.RangeUsed();
            if (used is null) return [];

            var lastCol = used.LastColumn().ColumnNumber();
            var rows = new List<string[]>();
            foreach (var row in used.Rows())
            {
                var cells = new string[lastCol];
                for (var c = 1; c <= lastCol; c++)
                    cells[c - 1] = sheet.Cell(row.RowNumber(), c).GetFormattedString().Trim();
                rows.Add(cells);
                if (rows.Count > MaxRows + 1) break;
            }
            return rows;
        }
    }

    private static List<string[]> ReadCsv(Stream stream)
    {
        using var ms = new MemoryStream();
        stream.CopyTo(ms);
        var bytes = ms.ToArray();
        var text = DecodeText(bytes);

        var firstLine = text.Split('\n', 2)[0];
        // Greek Excel saves CSV with ';'. Pick whichever separator the header uses most.
        var delimiter = firstLine.Count(c => c == ';') > firstLine.Count(c => c == ',') ? ';' : ',';
        return SplitCsv(text, delimiter);
    }

    private static string DecodeText(byte[] bytes)
    {
        try
        {
            return new UTF8Encoding(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true)
                .GetString(bytes).TrimStart('﻿');
        }
        catch (DecoderFallbackException)
        {
            // Older Greek Excel exports use Windows-1253.
            Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
            return Encoding.GetEncoding(1253).GetString(bytes);
        }
    }

    /// <summary>RFC 4180 style: quoted fields, doubled quotes, line breaks inside quotes.</summary>
    internal static List<string[]> SplitCsv(string text, char delimiter)
    {
        var rows = new List<string[]>();
        var fields = new List<string>();
        var field = new StringBuilder();
        var inQuotes = false;

        for (var i = 0; i < text.Length; i++)
        {
            var ch = text[i];
            if (inQuotes)
            {
                if (ch == '"' && i + 1 < text.Length && text[i + 1] == '"') { field.Append('"'); i++; }
                else if (ch == '"') inQuotes = false;
                else field.Append(ch);
            }
            else if (ch == '"') inQuotes = true;
            else if (ch == delimiter) { fields.Add(field.ToString().Trim()); field.Clear(); }
            else if (ch == '\n' || ch == '\r')
            {
                if (ch == '\r' && i + 1 < text.Length && text[i + 1] == '\n') i++;
                fields.Add(field.ToString().Trim()); field.Clear();
                rows.Add([.. fields]); fields.Clear();
                if (rows.Count > MaxRows + 1) return rows;
            }
            else field.Append(ch);
        }
        if (field.Length > 0 || fields.Count > 0)
        {
            fields.Add(field.ToString().Trim());
            rows.Add([.. fields]);
        }
        return rows;
    }

    private static IReadOnlyList<GuestImportRow> ToRows(List<string[]> table)
    {
        // Skip leading empty lines to find the header.
        var headerIndex = table.FindIndex(r => r.Any(c => !string.IsNullOrWhiteSpace(c)));
        if (headerIndex < 0) throw new GuestImportException("The file is empty.");

        var map = new Dictionary<string, int>();
        var header = table[headerIndex];
        for (var c = 0; c < header.Length; c++)
        {
            if (HeaderAliases.TryGetValue(header[c].Trim(), out var key))
                map.TryAdd(key, c);
        }
        if (!map.ContainsKey("first"))
            throw new GuestImportException("The first row must be a header with at least a FirstName (Όνομα) column.");

        var dataRows = table.Skip(headerIndex + 1)
            .Select((cells, i) => (cells, rowNumber: headerIndex + 2 + i))
            .Where(r => r.cells.Any(c => !string.IsNullOrWhiteSpace(c)))
            .ToList();
        if (dataRows.Count > MaxRows)
            throw new GuestImportException($"The file has more than {MaxRows} guests. Split it into smaller files.");

        return dataRows.Select(r => ToRow(r.cells, r.rowNumber, map)).ToList();
    }

    private static GuestImportRow ToRow(string[] cells, int rowNumber, Dictionary<string, int> map)
    {
        string? Get(string key) =>
            map.TryGetValue(key, out var i) && i < cells.Length && !string.IsNullOrWhiteSpace(cells[i])
                ? cells[i].Trim()
                : null;

        var errors = new List<string>();
        var first = Get("first") ?? "";
        var last = Get("last") ?? "";
        if (first.Length == 0) errors.Add("First name is missing.");
        if (first.Length > 100 || last.Length > 100) errors.Add("Name is longer than 100 characters.");

        var email = Get("email");
        if (email is not null && !IsEmail(email)) errors.Add($"'{email}' is not a valid email address.");

        var phone = Get("phone");
        if (phone is not null && phone.Count(char.IsDigit) < 7) errors.Add($"'{phone}' does not look like a phone number.");

        var plusOnes = 0;
        var plusRaw = Get("plus");
        if (plusRaw is not null && (!int.TryParse(plusRaw, NumberStyles.Integer, CultureInfo.InvariantCulture, out plusOnes)
                                    || plusOnes < 0 || plusOnes > MaxPlusOnes))
        {
            errors.Add($"Companions must be a whole number from 0 to {MaxPlusOnes}.");
            plusOnes = 0;
        }

        return new GuestImportRow(
            rowNumber, first, last, email, phone, Get("group"), ParseBool(Get("ceremony")),
            plusOnes, Get("tags"), Get("notes"), errors);
    }

    private static bool IsEmail(string value) =>
        value.Length <= 256 && MailAddress.TryCreate(value, out var addr) && addr.Address == value && value.Contains('.');

    private static bool ParseBool(string? value) =>
        value is not null && (value.Equals("true", StringComparison.OrdinalIgnoreCase)
                              || value is "1" or "x" or "X"
                              || value.Equals("yes", StringComparison.OrdinalIgnoreCase)
                              || value.Equals("ναι", StringComparison.OrdinalIgnoreCase));
}
