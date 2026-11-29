using InvitationPlatform.Domain.Catalog;

namespace InvitationPlatform.Domain.Tests;

public class EventLifecycleTests
{
    private static readonly DateTime Now = new(2026, 11, 29, 12, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void EventDate_UpTo12MonthsAhead_IsAllowed() =>
        Assert.Null(EventLifecycle.ValidateEventDate(Now.AddMonths(12), Now));

    [Fact]
    public void EventDate_MoreThan12MonthsAhead_IsRejected() =>
        Assert.NotNull(EventLifecycle.ValidateEventDate(Now.AddMonths(12).AddDays(1), Now));

    [Fact]
    public void NoEventDate_IsAllowed() =>
        Assert.Null(EventLifecycle.ValidateEventDate(null, Now));

    [Fact]
    public void PaidExpiry_IsEventDatePlusThreeMonths() =>
        Assert.Equal(new DateTime(2027, 12, 18), EventLifecycle.PaidExpiry(new DateTime(2027, 9, 18), Now));

    [Fact]
    public void PaidExpiry_WithoutDate_UsesLatestPossibleDate() =>
        Assert.Equal(Now.AddMonths(15), EventLifecycle.PaidExpiry(null, Now));

    [Fact]
    public void FreeExpiry_Is30DaysAfterPublish() =>
        Assert.Equal(Now.AddDays(30), EventLifecycle.FreeExpiry(Now));

    [Theory]
    [InlineData(null, "2027-06-01", false)] // setting the first date is free
    [InlineData("2027-06-01", "2027-06-01", false)]
    [InlineData("2027-06-01", "2027-07-01", true)]
    [InlineData("2027-06-01", null, true)]
    public void IsDateChange(string? current, string? next, bool expected) =>
        Assert.Equal(expected, EventLifecycle.IsDateChange(
            current is null ? null : DateTime.Parse(current), next is null ? null : DateTime.Parse(next)));

    [Fact]
    public void Catalog_MatchesDecidedPrices_AndPeopleLimits()
    {
        var byName = PackageCatalog.Packages.ToDictionary(p => p.Name);
        Assert.Equal([0m, 49m, 119m, 199m], new[] { "free", "silver", "gold", "platinum" }.Select(n => byName[n].Price));
        Assert.Equal([30, 100, 300, 1000], new[] { "free", "silver", "gold", "platinum" }.Select(n => (int)byName[n].Values["max_guests"]!));
        Assert.All(PackageCatalog.Packages, p => Assert.Equal(false, p.Values["guest_photo_uploads"]));
        Assert.All(PackageCatalog.Packages, p =>
            Assert.Equal(PackageCatalog.Features.Select(f => f.Key).OrderBy(k => k), p.Values.Keys.OrderBy(k => k)));
    }
}
