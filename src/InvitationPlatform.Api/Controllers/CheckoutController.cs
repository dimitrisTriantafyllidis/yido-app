using InvitationPlatform.Domain.Common;
using InvitationPlatform.Infrastructure.Services;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
[Authorize]
public class CheckoutController(
    ApplicationDbContext db,
    ITenantContext tenantContext,
    IStripeCheckoutService stripe,
    IConfiguration configuration,
    IAuditService audit,
    FunnelTracker funnel) : ControllerBase
{
    public record CreateCheckoutRequest(Guid EventId, Guid PackageId, bool AcceptTerms = false);
    public record CreateAddOnCheckoutRequest(Guid EventId, Guid AddOnId, bool AcceptTerms = false);

    private string TermsVersion => configuration["Legal:TermsVersion"] ?? "unversioned";

    private BadRequestObjectResult TermsRequired() => BadRequest(new ProblemDetails
    {
        Title = "You need to accept the terms before paying.",
        Extensions = { ["code"] = "terms_required" }
    });

    [HttpPost("create-session")]
    public async Task<IActionResult> CreateSession([FromBody] CreateCheckoutRequest request)
    {
        if (tenantContext.TenantId is null) return Forbid();
        if (!request.AcceptTerms) return TermsRequired();

        var ev = await db.Events
            .FirstOrDefaultAsync(e => e.Id == request.EventId && e.TenantId == tenantContext.TenantId);
        if (ev is null) return NotFound(new { title = "Event not found" });

        var package = await db.Packages.FirstOrDefaultAsync(p => p.Id == request.PackageId && p.IsActive);
        if (package is null) return NotFound(new { title = "Package not found" });
        if (package.Tier == PackageTier.Free || package.PriceAmount <= 0)
            return BadRequest(new { title = "The Free package is included with every event and cannot be purchased" });

        var activeSub = await db.Subscriptions
            .Include(s => s.Package)
            .FirstOrDefaultAsync(s => s.TenantId == tenantContext.TenantId
                                      && s.EventId == request.EventId
                                      && s.Status == SubscriptionStatus.Active);

        var isUpgrade = false;
        if (activeSub is not null)
        {
            if (activeSub.PackageId == package.Id)
                return Conflict(new { title = "Event already has this package active" });
            if (package.Tier <= activeSub.Package.Tier)
                return Conflict(new { title = "Can only upgrade to a higher package tier" });
            isUpgrade = true;
        }

        var subscription = new Subscription
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId.Value,
            EventId = request.EventId,
            PackageId = request.PackageId,
            Status = SubscriptionStatus.Pending,
            PaidAmount = package.PriceAmount,
            PaidCurrency = package.PriceCurrency
        };
        db.Subscriptions.Add(subscription);

        var order = new Order
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId.Value,
            SubscriptionId = subscription.Id,
            RelatedEntityId = request.EventId,
            OrderType = isUpgrade ? OrderType.Upgrade : OrderType.Package,
            Amount = package.PriceAmount,
            Currency = package.PriceCurrency,
            Status = OrderStatus.Pending,
            TermsVersion = TermsVersion,
            TermsAcceptedAt = DateTime.UtcNow
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        return await BeginCheckoutAsync(
            order,
            package.DisplayName,
            package.PriceAmount,
            package.StripePriceId,
            request.EventId,
            new Dictionary<string, string>
            {
                ["orderId"] = order.Id.ToString(),
                ["subscriptionId"] = subscription.Id.ToString(),
                ["tenantId"] = tenantContext.TenantId.Value.ToString(),
                ["eventId"] = request.EventId.ToString(),
                ["kind"] = isUpgrade ? "upgrade" : "package"
            },
            subscription);
    }

    [HttpPost("add-on")]
    public async Task<IActionResult> CreateAddOnSession([FromBody] CreateAddOnCheckoutRequest request)
    {
        if (tenantContext.TenantId is null) return Forbid();
        if (!request.AcceptTerms) return TermsRequired();

        var addOn = await db.AddOnProducts.FirstOrDefaultAsync(a => a.Id == request.AddOnId && a.IsActive);
        if (addOn is null) return NotFound(new { title = "Add-on not found" });

        var evOk = await db.Events.AnyAsync(e => e.Id == request.EventId && e.TenantId == tenantContext.TenantId);
        if (!evOk) return NotFound(new { title = "Event not found" });

        var order = new Order
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId.Value,
            RelatedEntityId = addOn.Id,
            OrderType = OrderType.AddOn,
            Amount = addOn.PriceAmount,
            Currency = addOn.PriceCurrency,
            Status = OrderStatus.Pending,
            TermsVersion = TermsVersion,
            TermsAcceptedAt = DateTime.UtcNow
        };
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        // stash event id on subscription id field via RelatedEntityId for add-on product;
        // event id goes in metadata / we store event on order by using a second write:
        // Use StripePaymentIntentId as temporary event id holder before payment — cleaner: metadata only.
        // Persist eventId by encoding in session metadata and also on order notes via RelatedEntityId = addOn,
        // and keep eventId in StripeSessionId until paid... Instead add EventId to order later.
        // Workaround: store eventId in StripePaymentIntentId until paid (cleared on activate).
        order.StripePaymentIntentId = $"event:{request.EventId}";
        await db.SaveChangesAsync();

        return await BeginCheckoutAsync(
            order,
            addOn.DisplayName,
            addOn.PriceAmount,
            addOn.StripePriceId,
            request.EventId,
            new Dictionary<string, string>
            {
                ["orderId"] = order.Id.ToString(),
                ["tenantId"] = tenantContext.TenantId.Value.ToString(),
                ["eventId"] = request.EventId.ToString(),
                ["kind"] = "addon",
                ["addOnId"] = addOn.Id.ToString()
            },
            null);
    }

    private async Task<IActionResult> BeginCheckoutAsync(
        Order order,
        string productName,
        decimal amount,
        string? stripePriceId,
        Guid eventId,
        Dictionary<string, string> metadata,
        Subscription? subscription)
    {
        var frontend = configuration["Frontend:Url"] ?? "http://localhost:3000";
        var apiBase = configuration["Frontend:ApiUrl"] ?? $"{Request.Scheme}://{Request.Host}";
        var successUrl = $"{frontend}/dashboard/events/{eventId}/pricing?checkout=success";
        var cancelUrl = $"{frontend}/dashboard/events/{eventId}/pricing?checkout=cancel";

        if (stripe.IsConfigured)
        {
            var session = order.OrderType == OrderType.AddOn
                ? await stripe.CreateAddOnCheckoutAsync(order.Id, productName, amount, stripePriceId, successUrl, cancelUrl, metadata)
                : await stripe.CreatePackageCheckoutAsync(order.Id, subscription!.Id, productName, amount, stripePriceId, successUrl, cancelUrl, metadata);

            order.StripeSessionId = session.SessionId;
            if (subscription is not null) subscription.StripeSessionId = session.SessionId;
            await db.SaveChangesAsync();
            return Ok(new { orderId = order.Id, subscriptionId = subscription?.Id, status = "pending", checkoutUrl = session.Url });
        }

        if (!configuration.GetValue("Stripe:AllowDevBypass", false))
            return Problem(
                title: "Payments are not available",
                detail: "Stripe is not configured and the development bypass is disabled.",
                statusCode: StatusCodes.Status503ServiceUnavailable);

        order.StripeSessionId = $"dev_{order.Id:N}";
        if (subscription is not null) subscription.StripeSessionId = order.StripeSessionId;
        await db.SaveChangesAsync();

        return Ok(new
        {
            orderId = order.Id,
            subscriptionId = subscription?.Id,
            status = "pending",
            checkoutUrl = $"{apiBase}/api/v1/checkout/dev-complete/{order.Id}",
            message = "Stripe not configured — using development bypass"
        });
    }

    [HttpGet("dev-complete/{orderId:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> DevComplete(Guid orderId)
    {
        if (!configuration.GetValue("Stripe:AllowDevBypass", false))
            return NotFound();

        var eventId = await ActivateOrderAsync(orderId, "dev_bypass", null);
        if (eventId is null)
            return NotFound(new { title = "Order not found or already paid" });

        return Redirect($"{configuration["Frontend:Url"] ?? "http://localhost:3000"}/dashboard/events/{eventId}/pricing?checkout=success");
    }

    [HttpPost("webhook")]
    [AllowAnonymous]
    public async Task<IActionResult> StripeWebhook()
    {
        using var reader = new StreamReader(Request.Body);
        var json = await reader.ReadToEndAsync();
        var signature = Request.Headers["Stripe-Signature"].ToString();

        var parsed = await stripe.ParseWebhookAsync(json, signature);
        if (parsed is null)
            return BadRequest(new { title = "Invalid webhook signature" });

        // Stripe can deliver the same event more than once. Record each event id so a
        // replay never activates an order twice (the primary key also guards against races).
        if (await db.ProcessedStripeEvents.AnyAsync(e => e.StripeEventId == parsed.EventId))
            return Ok();

        db.ProcessedStripeEvents.Add(new ProcessedStripeEvent
        {
            StripeEventId = parsed.EventId,
            EventType = parsed.EventType
        });

        try
        {
            if (parsed.EventType is "checkout.session.completed" or "payment_intent.succeeded"
                && parsed.Metadata.TryGetValue("orderId", out var orderIdStr)
                && Guid.TryParse(orderIdStr, out var orderId))
            {
                // Saves the processed-event row in the same SaveChanges as the activation.
                await ActivateOrderAsync(orderId, parsed.SessionId, parsed.PaymentIntentId);
            }

            if (db.ChangeTracker.HasChanges())
                await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // A concurrent delivery of the same event won the race; nothing more to do.
            var alreadyProcessed = await db.ProcessedStripeEvents.AsNoTracking()
                .AnyAsync(e => e.StripeEventId == parsed.EventId);
            if (!alreadyProcessed) throw;
        }

        return Ok();
    }

    /// <summary>
    /// Marks an order paid. Called from the anonymous Stripe webhook and dev bypass, where no
    /// tenant is resolved, so tenant query filters are bypassed and the order is found by id.
    /// </summary>
    /// <returns>EventId for redirect, or null if failed.</returns>
    private async Task<Guid?> ActivateOrderAsync(Guid orderId, string? sessionId, string? paymentIntentId)
    {
        var order = await db.Orders.IgnoreQueryFilters().FirstOrDefaultAsync(o => o.Id == orderId);
        if (order is null || order.Status == OrderStatus.Paid) return null;

        Guid? eventId = null;

        if (order.OrderType is OrderType.Package or OrderType.Upgrade)
        {
            var subscription = await db.Subscriptions
                .IgnoreQueryFilters()
                .Include(s => s.Package)
                .FirstOrDefaultAsync(s => s.Id == order.SubscriptionId);
            if (subscription is null) return null;
            eventId = subscription.EventId;

            if (order.OrderType == OrderType.Upgrade)
            {
                var previous = await db.Subscriptions
                    .IgnoreQueryFilters()
                    .Where(s => s.TenantId == subscription.TenantId
                                && s.EventId == subscription.EventId
                                && s.Status == SubscriptionStatus.Active
                                && s.Id != subscription.Id)
                    .ToListAsync();
                foreach (var p in previous)
                    p.Status = SubscriptionStatus.Cancelled;
            }

            var evt = await db.Events.IgnoreQueryFilters().FirstOrDefaultAsync(e => e.Id == subscription.EventId && !e.IsDeleted);

            subscription.Status = SubscriptionStatus.Active;
            subscription.ActivatedAt = DateTime.UtcNow;
            subscription.PaidAt = DateTime.UtcNow;
            // Paid access follows the event date (event + 3 months), not the purchase date.
            subscription.ExpiresAt = EventLifecycle.PaidExpiry(evt?.EventDate, DateTime.UtcNow);
            if (!string.IsNullOrEmpty(sessionId) && !sessionId.StartsWith("dev_"))
                subscription.StripeSessionId = sessionId;
            if (!string.IsNullOrEmpty(paymentIntentId))
                subscription.StripePaymentIntentId = paymentIntentId;

            if (evt is not null)
            {
                evt.ExpiresAt = subscription.ExpiresAt;
                // A Free invitation that went offline after 30 days comes back once paid.
                if (evt.Status == EventStatus.Expired)
                    evt.Status = EventStatus.Published;
            }
        }
        else if (order.OrderType == OrderType.AddOn && order.RelatedEntityId is Guid addOnId)
        {
            var addOn = await db.AddOnProducts.FirstOrDefaultAsync(a => a.Id == addOnId);
            if (addOn is null) return null;

            if (order.StripePaymentIntentId?.StartsWith("event:") == true
                && Guid.TryParse(order.StripePaymentIntentId["event:".Length..], out var eid))
            {
                eventId = eid;
            }

            if (eventId is null) return null;

            db.TenantFeatureOverrides.Add(new TenantFeatureOverride
            {
                Id = Guid.NewGuid(),
                TenantId = order.TenantId,
                EventId = eventId,
                FeatureKey = addOn.FeatureKey,
                IntegerValue = addOn.IntegerDelta > 0 ? addOn.IntegerDelta : null,
                BooleanValue = addOn.BooleanValue,
                Reason = $"Purchased add-on {addOn.Key}"
            });
        }

        order.Status = OrderStatus.Paid;
        order.PaidAt = DateTime.UtcNow;
        if (!string.IsNullOrEmpty(sessionId)) order.StripeSessionId = sessionId;
        if (!string.IsNullOrEmpty(paymentIntentId) && !paymentIntentId.StartsWith("event:"))
            order.StripePaymentIntentId = paymentIntentId;
        else if (order.StripePaymentIntentId?.StartsWith("event:") == true)
            order.StripePaymentIntentId = paymentIntentId;

        await db.SaveChangesAsync();
        await funnel.TrackAsync(FunnelSteps.Purchased, order.TenantId, eventId, key: order.Id.ToString(),
            detail: $"{order.OrderType}:{order.Amount:0.##}");
        await audit.LogAsync("checkout.activated", tenantId: order.TenantId, eventId: eventId,
            entityType: "Order", entityId: order.Id.ToString(), details: $"type={order.OrderType}");
        return eventId;
    }
}
