namespace InvitationPlatform.Application.Common;

/// <summary>
/// Masks personal data before it is written to logs (GDPR: logs are kept longer
/// and seen by more people than the database).
/// </summary>
public static class PiiMask
{
    /// <summary>"maria.p@example.com" → "m***@e***.com"</summary>
    public static string Email(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return string.Empty;

        var at = email.IndexOf('@');
        if (at <= 0 || at == email.Length - 1) return "***";

        var local = email[..at];
        var domain = email[(at + 1)..];
        var dot = domain.LastIndexOf('.');
        var maskedDomain = dot > 0
            ? $"{domain[0]}***{domain[dot..]}"
            : $"{domain[0]}***";

        return $"{local[0]}***@{maskedDomain}";
    }

    /// <summary>"+30 694 123 4567" → "***4567"</summary>
    public static string Phone(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone)) return string.Empty;

        var digits = new string(phone.Where(char.IsDigit).ToArray());
        return digits.Length <= 4 ? "***" : $"***{digits[^4..]}";
    }
}
