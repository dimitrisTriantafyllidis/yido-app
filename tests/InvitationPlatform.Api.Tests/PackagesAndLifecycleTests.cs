using InvitationPlatform.Application.Common;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Identity;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests;

public class PackagesAndLifecycleTests(ApiWebApplicationFactory factory) : IClassFixture<ApiWebApplicationFactory>
{
    private async Task<(IServiceScope Scope, ApplicationDbContext Db, Event Event)> NewEventAsync()
    {
        var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await DatabaseSeeder.SyncPackageCatalogAsync(db);

        var tenant = new Tenant { Id = Guid.NewGuid(), Name = "T", Slug = $"t-{Guid.NewGuid():N}" };
        // Act as the tenant's owner, as TenantResolutionMiddleware does for a signed-in request.
        ((TenantContext)scope.ServiceProvider.GetRequiredService<ITenantContext>()).TenantId = tenant.Id;
        var evt = new Event { Id = Guid.NewGuid(), TenantId = tenant.Id, Title = "Wedding", EventDate = new DateTime(2027, 9, 18) };
        db.AddRange(tenant, evt);
        scope.ServiceProvider.GetRequiredService<EventLifecycleService>().AddFreeSubscription(evt);
        await db.SaveChangesAsync();
        return (scope, db, evt);
    }

    [Fact]
    public async Task CatalogSync_IsIdempotent_AndRetiresOldFeatures()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await DatabaseSeeder.SyncPackageCatalogAsync(db);
        await DatabaseSeeder.SyncPackageCatalogAsync(db);

        var catalogIds = PackageCatalog.Packages.Select(p => p.Id).ToArray();
        Assert.Equal(4, await db.Packages.CountAsync(p => catalogIds.Contains(p.Id) && p.IsActive));
        Assert.False(await db.Features.AnyAsync(f => f.Key == "event_duration_months"));
        Assert.Equal(4 * PackageCatalog.Features.Length,
            await db.PackageFeatures.CountAsync(pf => catalogIds.Contains(pf.PackageId)));
        var gold = await db.Packages.SingleAsync(p => p.Id == PackageCatalog.GoldId);
        Assert.Equal((PackageTier.Gold, 119m), (gold.Tier, gold.PriceAmount));
    }

    [Fact]
    public async Task NewEvent_HasFreeSubscription_With30PeopleLimit()
    {
        var (scope, _, evt) = await NewEventAsync();
        using var _s = scope;
        var entitlements = scope.ServiceProvider.GetRequiredService<IFeatureEntitlementService>();

        Assert.Equal(30, await entitlements.GetIntegerLimitAsync(evt.TenantId, evt.Id, "max_guests"));
        Assert.False(await entitlements.HasBooleanFeatureAsync(evt.TenantId, evt.Id, "remove_branding"));
    }

    [Fact]
    public async Task PeopleLimit_CountsCompanions()
    {
        var (scope, _, evt) = await NewEventAsync();
        using var _s = scope;
        var entitlements = scope.ServiceProvider.GetRequiredService<IFeatureEntitlementService>();

        // 28 people already invited; a guest with 2 companions (3 people) would make 31 > 30.
        await entitlements.EnsureCapacityAsync(evt.TenantId, evt.Id, "max_guests", 28, 2);
        await Assert.ThrowsAsync<EntitlementException>(() =>
            entitlements.EnsureCapacityAsync(evt.TenantId, evt.Id, "max_guests", 28, 3));
    }

    [Fact]
    public async Task Publishing_Free_StartsThirtyDayWindow()
    {
        var (scope, _, evt) = await NewEventAsync();
        using var _s = scope;
        var lifecycle = scope.ServiceProvider.GetRequiredService<EventLifecycleService>();

        var sub = await lifecycle.GetActiveSubscriptionAsync(evt.TenantId, evt.Id);
        Assert.NotNull(sub);
        Assert.Null(sub.ExpiresAt);

        lifecycle.OnPublished(evt, sub);

        Assert.NotNull(evt.PublishedAt);
        Assert.Equal(evt.PublishedAt!.Value.AddDays(30), sub.ExpiresAt);
        Assert.Equal(sub.ExpiresAt, evt.ExpiresAt);
    }

    [Fact]
    public async Task PaidSubscription_ExpiryFollowsEventDate()
    {
        var (scope, db, evt) = await NewEventAsync();
        using var _s = scope;
        var lifecycle = scope.ServiceProvider.GetRequiredService<EventLifecycleService>();

        var free = await lifecycle.GetActiveSubscriptionAsync(evt.TenantId, evt.Id);
        free!.Status = SubscriptionStatus.Cancelled;
        db.Subscriptions.Add(new Subscription
        {
            Id = Guid.NewGuid(), TenantId = evt.TenantId, EventId = evt.Id, PackageId = PackageCatalog.GoldId,
            Status = SubscriptionStatus.Active, ActivatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        evt.EventDate = new DateTime(2027, 10, 1);
        await lifecycle.OnEventDateChangedAsync(evt);

        Assert.Equal(new DateTime(2028, 1, 1), evt.ExpiresAt);
    }
}
