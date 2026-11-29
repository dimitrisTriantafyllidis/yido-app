using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Infrastructure.Services;

/// <summary>Applies the lifecycle rules in <see cref="EventLifecycle"/> to events and subscriptions.</summary>
public class EventLifecycleService(ApplicationDbContext db)
{
    /// <summary>Every new event starts on an active Free subscription, so it can be published without paying.</summary>
    public Subscription AddFreeSubscription(Event evt)
    {
        var now = DateTime.UtcNow;
        var sub = new Subscription
        {
            Id = Guid.NewGuid(),
            TenantId = evt.TenantId,
            EventId = evt.Id,
            PackageId = PackageCatalog.FreeId,
            Status = SubscriptionStatus.Active,
            PaidAmount = 0m,
            PaidCurrency = "EUR",
            ActivatedAt = now
            // ExpiresAt stays null until first publish (then + 30 days).
        };
        db.Subscriptions.Add(sub);
        return sub;
    }

    public Task<Subscription?> GetActiveSubscriptionAsync(Guid tenantId, Guid eventId) =>
        db.Subscriptions
            .Include(s => s.Package)
            .Where(s => s.TenantId == tenantId
                        && s.EventId == eventId
                        && s.Status == SubscriptionStatus.Active
                        && (s.ExpiresAt == null || s.ExpiresAt > DateTime.UtcNow))
            .OrderByDescending(s => s.ActivatedAt ?? s.CreatedAt)
            .FirstOrDefaultAsync();

    /// <summary>
    /// Call when an event is published. A Free event starts its 30-day window on first publish;
    /// a paid event's expiry follows the event date.
    /// </summary>
    public void OnPublished(Event evt, Subscription subscription)
    {
        var now = DateTime.UtcNow;
        evt.PublishedAt ??= now;

        if (subscription.Package.Tier == PackageTier.Free)
        {
            subscription.ExpiresAt ??= EventLifecycle.FreeExpiry(evt.PublishedAt.Value);
            evt.ExpiresAt = subscription.ExpiresAt;
        }
        else
        {
            subscription.ExpiresAt = EventLifecycle.PaidExpiry(evt.EventDate, now);
            evt.ExpiresAt = subscription.ExpiresAt;
        }
    }

    /// <summary>Recalculate paid expiry after the event date changed. Free expiry is unaffected.</summary>
    public async Task OnEventDateChangedAsync(Event evt)
    {
        var sub = await GetActiveSubscriptionAsync(evt.TenantId, evt.Id);
        if (sub is null || sub.Package.Tier == PackageTier.Free) return;

        sub.ExpiresAt = EventLifecycle.PaidExpiry(evt.EventDate, DateTime.UtcNow);
        evt.ExpiresAt = sub.ExpiresAt;
    }
}
