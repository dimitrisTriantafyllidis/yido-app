namespace InvitationPlatform.Api.Controllers;

/// <summary>
/// Admin date filters arrive as plain dates ("2027-01-10") with no time zone. They mean that calendar
/// day, so they are read as UTC, not converted from the server's local time.
/// </summary>
internal static class AdminDates
{
    public static DateTime AsUtc(DateTime value) =>
        value.Kind == DateTimeKind.Unspecified ? DateTime.SpecifyKind(value, DateTimeKind.Utc) : value.ToUniversalTime();
}
