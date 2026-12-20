using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Common;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace InvitationPlatform.Infrastructure.Payments;

/// <summary>
/// What a paid or refunded order does to the event (backlog §2.3). Orders are found by id and the
/// tenant filter is bypassed, because the Stripe webhook runs without a signed-in user.
/// </summary>
public class OrderService(
    ApplicationDbContext db,
    IAuditService audit,
    FunnelTracker funnel,
    IConfiguration configuration,
    ILogger<OrderService> logger)
{
    private decimal VatRate => configuration.GetValue("Tax:VatRate", Billing.DefaultVatRate);

    /// <summary>Sets what the customer pays, with its VAT split.</summary>
    public void SetAmount(Order order, decimal grossAmount)
    {
        order.Amount = grossAmount;
        order.VatRate = VatRate;
        (order.NetAmount, order.VatAmount) = Billing.SplitVat(grossAmount, VatRate);
    }

    /// <summary>
    /// Marks a pending order paid and switches the event to what was bought.
    /// <paramref name="amountPaid"/> is what Stripe really charged: a promotion code makes it lower
    /// than the price. Null keeps the price.
    /// </summary>
    /// <returns>The activated order, or null when there is nothing to activate (unknown, paid or refunded order).</returns>
    public async Task<ActivatedOrder?> ActivateAsync(Guid orderId, string? sessionId, string? paymentIntentId, decimal? amountPaid = null)
    {
        var order = await db.Orders.IgnoreQueryFilters().FirstOrDefaultAsync(o => o.Id == orderId);
        if (order is null || order.Status != OrderStatus.Pending) return null;

        if (amountPaid is decimal paid) SetAmount(order, paid);

        var superseded = false;
        if (order.OrderType == OrderType.AddOn)
        {
            var addOn = await db.AddOnProducts.FirstOrDefaultAsync(a => a.Id == order.RelatedEntityId);
            if (addOn is null || order.EventId is null) return null;
            db.TenantFeatureOverrides.Add(new TenantFeatureOverride
            {
                Id = Guid.NewGuid(),
                TenantId = order.TenantId,
                EventId = order.EventId,
                OrderId = order.Id,
                FeatureKey = addOn.FeatureKey,
                IntegerValue = addOn.IntegerDelta > 0 ? addOn.IntegerDelta : null,
                BooleanValue = addOn.BooleanValue,
                Reason = $"Purchased add-on {addOn.Key}"
            });
        }
        else
        {
            var subscription = await PackageSubscriptions(order.TenantId).FirstOrDefaultAsync(s => s.Id == order.SubscriptionId);
            if (subscription is null) return null;
            order.EventId ??= subscription.EventId;

            var active = await PackageSubscriptions(order.TenantId)
                .Where(s => s.EventId == subscription.EventId && s.Status == SubscriptionStatus.Active && s.Id != subscription.Id)
                .ToListAsync();

            subscription.PaidAt = DateTime.UtcNow;
            // Everything paid for this event's package so far: the next upgrade subtracts it.
            subscription.PaidAmount = order.Amount + active.Max(s => s.PaidAmount ?? 0m, 0m);
            if (!string.IsNullOrEmpty(sessionId)) subscription.StripeSessionId = sessionId;
            if (!string.IsNullOrEmpty(paymentIntentId)) subscription.StripePaymentIntentId = paymentIntentId;

            // An old checkout page paid after a better package was bought must not downgrade the event.
            superseded = active.Any(s => s.Package.Tier >= subscription.Package.Tier);
            if (superseded)
            {
                subscription.Status = SubscriptionStatus.Cancelled;
            }
            else
            {
                foreach (var s in active) s.Status = SubscriptionStatus.Cancelled;
                await MakeActiveAsync(subscription);
                subscription.ActivatedAt = DateTime.UtcNow;
            }
        }

        order.Status = OrderStatus.Paid;
        order.PaidAt = DateTime.UtcNow;
        if (!string.IsNullOrEmpty(sessionId)) order.StripeSessionId = sessionId;
        if (!string.IsNullOrEmpty(paymentIntentId)) order.StripePaymentIntentId = paymentIntentId;
        await db.SaveChangesAsync();

        await funnel.TrackAsync(FunnelSteps.Purchased, order.TenantId, order.EventId, key: order.Id.ToString(),
            detail: $"{order.OrderType}:{order.Amount:0.##}");
        await audit.LogAsync(superseded ? "checkout.paid_but_not_needed" : "checkout.activated",
            tenantId: order.TenantId, eventId: order.EventId, entityType: "Order", entityId: order.Id.ToString(),
            details: $"type={order.OrderType}; amount={order.Amount:0.00}{(superseded ? "; refund this order" : "")}");

        if (superseded)
            logger.LogWarning("Order {OrderId} was paid but the event already has the same or a better package: refund it", order.Id);
        return new ActivatedOrder(order.EventId!.Value, Confirm: !superseded);
    }

    /// <summary>Null when the order can be refunded, otherwise the reason it cannot.</summary>
    public async Task<string?> WhyNotRefundableAsync(Order order)
    {
        if (order.Status != OrderStatus.Paid) return "Only paid orders can be refunded.";
        if (order.OrderType == OrderType.AddOn) return null;

        var subscription = await PackageSubscriptions(order.TenantId).FirstOrDefaultAsync(s => s.Id == order.SubscriptionId);
        if (subscription is null) return null;

        // The upgrade's price already took this payment into account, so the upgrade goes first.
        var upgradedLater = await db.Orders.IgnoreQueryFilters().AnyAsync(o =>
            o.TenantId == order.TenantId && o.Id != order.Id && o.OrderType == OrderType.Upgrade
            && o.Status == OrderStatus.Paid && o.PaidAt > order.PaidAt
            && o.Subscription!.EventId == subscription.EventId
            && o.Subscription.Status != SubscriptionStatus.Cancelled);
        return upgradedLater ? "This package was upgraded later. Refund the upgrade first." : null;
    }

    /// <summary>
    /// Marks an order refunded and takes back what it gave: the event returns to the package it had
    /// before, or to Free. Call it after the money has been returned.
    /// </summary>
    public async Task MarkRefundedAsync(Order order)
    {
        order.Status = OrderStatus.Refunded;
        order.RefundedAt = DateTime.UtcNow;

        if (order.OrderType == OrderType.AddOn)
        {
            db.TenantFeatureOverrides.RemoveRange(
                await db.TenantFeatureOverrides.IgnoreQueryFilters().Where(o => o.OrderId == order.Id).ToListAsync());
        }
        else
        {
            var subscription = await PackageSubscriptions(order.TenantId).FirstOrDefaultAsync(s => s.Id == order.SubscriptionId);
            if (subscription is { Status: not SubscriptionStatus.Cancelled })
            {
                subscription.Status = SubscriptionStatus.Cancelled;

                var earlier = await PackageSubscriptions(order.TenantId)
                    .Where(s => s.EventId == subscription.EventId && s.Id != subscription.Id && s.ActivatedAt != null
                                && (s.Package.Tier == PackageTier.Free
                                    || s.Orders.Any(o => o.Status == OrderStatus.Paid && o.Id != order.Id)))
                    .OrderByDescending(s => s.Package.Tier)
                    .FirstOrDefaultAsync();
                if (earlier is null)
                {
                    earlier = new Subscription
                    {
                        Id = Guid.NewGuid(), TenantId = order.TenantId, EventId = subscription.EventId,
                        PackageId = PackageCatalog.FreeId, PaidAmount = 0m, PaidCurrency = "EUR", ActivatedAt = DateTime.UtcNow,
                        Package = await db.Packages.FirstAsync(p => p.Id == PackageCatalog.FreeId)
                    };
                    db.Subscriptions.Add(earlier);
                }
                await MakeActiveAsync(earlier);
            }
        }
        await db.SaveChangesAsync();
    }

    private IQueryable<Subscription> PackageSubscriptions(Guid tenantId) =>
        db.Subscriptions.IgnoreQueryFilters().Include(s => s.Package).Where(s => s.TenantId == tenantId);

    /// <summary>Puts a subscription in charge of its event and sets how long the event stays online.</summary>
    private async Task MakeActiveAsync(Subscription subscription)
    {
        var evt = await db.Events.IgnoreQueryFilters()
            .FirstOrDefaultAsync(e => e.Id == subscription.EventId && !e.IsDeleted);

        subscription.Status = SubscriptionStatus.Active;
        // Paid access follows the event date (event + 3 months); Free runs 30 days from first publish.
        subscription.ExpiresAt = subscription.Package.Tier == PackageTier.Free
            ? evt?.PublishedAt is DateTime published ? EventLifecycle.FreeExpiry(published) : null
            : EventLifecycle.PaidExpiry(evt?.EventDate, DateTime.UtcNow);

        if (evt is null) return;
        evt.ExpiresAt = subscription.ExpiresAt;
        // A Free invitation that went offline after 30 days comes back once paid.
        if (evt.Status == EventStatus.Expired && subscription.Package.Tier != PackageTier.Free)
            evt.Status = EventStatus.Published;
    }
}

/// <summary>An order that was just paid. Confirm = tell the customer by email.</summary>
public sealed record ActivatedOrder(Guid EventId, bool Confirm);

internal static class EnumerableMax
{
    /// <summary>Max with a value for an empty list.</summary>
    public static decimal Max<T>(this IReadOnlyCollection<T> items, Func<T, decimal> selector, decimal whenEmpty) =>
        items.Count == 0 ? whenEmpty : Enumerable.Max(items, selector);
}
