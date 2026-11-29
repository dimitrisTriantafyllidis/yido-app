namespace InvitationPlatform.Domain.Catalog;

/// <summary>Pure event lifecycle rules (backlog §2.2). No I/O, so they are easy to test.</summary>
public static class EventLifecycle
{
    /// <summary>Null when the date is allowed, otherwise the reason it is not.</summary>
    public static string? ValidateEventDate(DateTime? eventDate, DateTime utcNow)
    {
        if (eventDate is null) return null;
        if (eventDate.Value > utcNow.AddMonths(PackageCatalog.MaxMonthsAhead))
            return $"The event date can be at most {PackageCatalog.MaxMonthsAhead} months ahead.";
        return null;
    }

    /// <summary>
    /// When paid access ends: the event date + 3 months. Without a date, the furthest a date
    /// could be set (12 months) + 3 months, recalculated once the owner sets the date.
    /// </summary>
    public static DateTime PaidExpiry(DateTime? eventDate, DateTime utcNow) =>
        (eventDate ?? utcNow.AddMonths(PackageCatalog.MaxMonthsAhead))
            .AddMonths(PackageCatalog.MonthsAfterEvent);

    /// <summary>When a Free invitation goes offline: 30 days after it was first published.</summary>
    public static DateTime FreeExpiry(DateTime publishedAtUtc) =>
        publishedAtUtc.AddDays(PackageCatalog.FreePublishDays);

    /// <summary>True when changing from <paramref name="current"/> to <paramref name="next"/> counts as a date change.</summary>
    public static bool IsDateChange(DateTime? current, DateTime? next) =>
        current is not null && next != current;
}
