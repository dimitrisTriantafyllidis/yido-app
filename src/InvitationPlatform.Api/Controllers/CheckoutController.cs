using Hangfire;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Jobs;
using InvitationPlatform.Infrastructure.Payments;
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
    OrderService orders,
    IEmailSender emailSender,
    ILogger<CheckoutController> logger) : ControllerBase
{
    /// <summary>Who is billed. The invoice fields count only when WantsInvoice is true.</summary>
    public record BillingInput(
        string? Country, string? Name, bool WantsInvoice = false, string? CompanyName = null,
        string? VatNumber = null, string? TaxOffice = null, string? Address = null);

    public record CreateCheckoutRequest(
        Guid EventId, Guid PackageId, bool AcceptTerms = false, bool AcceptWithdrawalWaiver = false, BillingInput? Billing = null);
    public record CreateAddOnCheckoutRequest(
        Guid EventId, Guid AddOnId, bool AcceptTerms = false, bool AcceptWithdrawalWaiver = false, BillingInput? Billing = null);

    private string TermsVersion => configuration["Legal:TermsVersion"] ?? "unversioned";

    private BadRequestObjectResult Refuse(string code, string title) => BadRequest(new ProblemDetails
    {
        Title = title,
        Status = StatusCodes.Status400BadRequest,
        Extensions = { ["code"] = code }
    });

    /// <summary>Null when the customer may buy, otherwise the answer to return.</summary>
    private IActionResult? CheckConsentAndBilling(bool acceptTerms, bool acceptWaiver, BillingInput? billing)
    {
        // Only the customer can accept terms and spend their money, not an admin acting as them.
        if (tenantContext.IsImpersonating)
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Title = "Only the customer can buy a package. End the customer session first.",
                Status = StatusCodes.Status403Forbidden
            });
        if (!acceptTerms) return Refuse("terms_required", "You need to accept the terms before paying.");
        if (!acceptWaiver) return Refuse("waiver_required", "You need to agree that the service starts immediately.");
        if (!string.Equals(billing?.Country?.Trim(), Billing.OnlyCountry, StringComparison.OrdinalIgnoreCase))
            return Refuse("country_not_supported", "YIDO is available only to customers in Greece for now.");
        if (string.IsNullOrWhiteSpace(billing!.Name)) return Refuse("billing_name_required", "Enter the name for the receipt.");
        if (!billing.WantsInvoice) return null;
        if (!Billing.IsValidAfm(billing.VatNumber?.Trim())) return Refuse("invalid_vat_number", "The tax number (ΑΦΜ) is not valid.");
        if (string.IsNullOrWhiteSpace(billing.CompanyName) || string.IsNullOrWhiteSpace(billing.TaxOffice)
            || string.IsNullOrWhiteSpace(billing.Address))
            return Refuse("invoice_details_required", "An invoice needs the company name, tax office and address.");
        return null;
    }

    private Order NewOrder(OrderType type, Guid eventId, decimal amount, string currency, BillingInput billing)
    {
        static string? Clip(string? v, int max) => string.IsNullOrWhiteSpace(v) ? null : v.Trim()[..Math.Min(v.Trim().Length, max)];
        var now = DateTime.UtcNow;
        var order = new Order
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId!.Value,
            EventId = eventId,
            OrderType = type,
            Currency = currency,
            Status = OrderStatus.Pending,
            TermsVersion = TermsVersion,
            TermsAcceptedAt = now,
            WithdrawalWaiverText = Billing.WithdrawalWaiverText,
            WithdrawalWaiverAt = now,
            BillingCountry = Billing.OnlyCountry,
            BillingName = Clip(billing.Name, 200),
            WantsInvoice = billing.WantsInvoice
        };
        if (billing.WantsInvoice)
        {
            order.CompanyName = Clip(billing.CompanyName, 200);
            order.VatNumber = Clip(billing.VatNumber, 20);
            order.TaxOffice = Clip(billing.TaxOffice, 100);
            order.BillingAddress = Clip(billing.Address, 300);
        }
        orders.SetAmount(order, amount);
        return order;
    }

    private sealed record Offer(Package Package, bool IsUpgrade, decimal AlreadyPaid, decimal Amount);

    /// <summary>What buying this package for this event costs now, or why it cannot be bought.</summary>
    private async Task<(Offer? Offer, IActionResult? Error)> PriceAsync(Guid eventId, Guid packageId)
    {
        if (!await db.Events.AnyAsync(e => e.Id == eventId && e.TenantId == tenantContext.TenantId))
            return (null, NotFound(new { title = "Event not found" }));

        var package = await db.Packages.FirstOrDefaultAsync(p => p.Id == packageId && p.IsActive);
        if (package is null) return (null, NotFound(new { title = "Package not found" }));
        if (package.Tier == PackageTier.Free || package.PriceAmount <= 0)
            return (null, BadRequest(new { title = "The Free package is included with every event and cannot be purchased" }));

        var active = await db.Subscriptions
            .Include(s => s.Package)
            .Where(s => s.TenantId == tenantContext.TenantId && s.EventId == eventId && s.Status == SubscriptionStatus.Active)
            .OrderByDescending(s => s.Package.Tier)
            .FirstOrDefaultAsync();
        if (active is not null && active.PackageId == package.Id)
            return (null, Conflict(new { title = "Event already has this package active" }));
        if (active is not null && package.Tier <= active.Package.Tier)
            return (null, Conflict(new { title = "Can only upgrade to a higher package tier" }));

        // Free -> paid is a first purchase; paid -> higher charges the difference.
        var isUpgrade = active is not null && active.Package.Tier != PackageTier.Free;
        var alreadyPaid = isUpgrade ? active!.PaidAmount ?? 0m : 0m;
        return (new Offer(package, isUpgrade, alreadyPaid, Billing.UpgradePrice(package.PriceAmount, alreadyPaid)), null);
    }

    /// <summary>Price, VAT and legal text for the checkout screen, so it shows exactly what will be stored.</summary>
    [HttpGet("quote")]
    public async Task<IActionResult> GetQuote([FromQuery] Guid eventId, [FromQuery] Guid packageId)
    {
        if (tenantContext.TenantId is null) return Forbid();
        var (offer, error) = await PriceAsync(eventId, packageId);
        if (offer is null) return error!;

        var preview = new Order();
        orders.SetAmount(preview, offer.Amount);
        return Ok(new
        {
            packageName = offer.Package.DisplayName,
            offer.IsUpgrade,
            price = offer.Package.PriceAmount,
            offer.AlreadyPaid,
            total = offer.Amount,
            net = preview.NetAmount,
            vat = preview.VatAmount,
            vatRate = preview.VatRate,
            withdrawalWaiverText = Billing.WithdrawalWaiverText
        });
    }

    [HttpPost("create-session")]
    public async Task<IActionResult> CreateSession([FromBody] CreateCheckoutRequest request)
    {
        if (tenantContext.TenantId is null) return Forbid();
        if (CheckConsentAndBilling(request.AcceptTerms, request.AcceptWithdrawalWaiver, request.Billing) is { } refused) return refused;

        var (offer, error) = await PriceAsync(request.EventId, request.PackageId);
        if (offer is null) return error!;

        var subscription = new Subscription
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId.Value,
            EventId = request.EventId,
            PackageId = offer.Package.Id,
            Status = SubscriptionStatus.Pending,
            PaidCurrency = offer.Package.PriceCurrency
        };
        db.Subscriptions.Add(subscription);

        var order = NewOrder(offer.IsUpgrade ? OrderType.Upgrade : OrderType.Package, request.EventId,
            offer.Amount, offer.Package.PriceCurrency, request.Billing!);
        order.SubscriptionId = subscription.Id;
        order.RelatedEntityId = request.EventId;
        db.Orders.Add(order);
        await db.SaveChangesAsync();

        return await BeginCheckoutAsync(
            order,
            offer.IsUpgrade ? $"Αναβάθμιση σε {offer.Package.DisplayName}" : offer.Package.DisplayName,
            offer.Amount,
            // A fixed Stripe price is the full price, so an upgrade must send its own amount.
            offer.IsUpgrade ? null : offer.Package.StripePriceId,
            request.EventId,
            new Dictionary<string, string>
            {
                ["orderId"] = order.Id.ToString(),
                ["subscriptionId"] = subscription.Id.ToString(),
                ["tenantId"] = tenantContext.TenantId.Value.ToString(),
                ["eventId"] = request.EventId.ToString(),
                ["kind"] = offer.IsUpgrade ? "upgrade" : "package"
            },
            subscription);
    }

    [HttpPost("add-on")]
    public async Task<IActionResult> CreateAddOnSession([FromBody] CreateAddOnCheckoutRequest request)
    {
        if (tenantContext.TenantId is null) return Forbid();
        if (CheckConsentAndBilling(request.AcceptTerms, request.AcceptWithdrawalWaiver, request.Billing) is { } refused) return refused;

        var addOn = await db.AddOnProducts.FirstOrDefaultAsync(a => a.Id == request.AddOnId && a.IsActive);
        if (addOn is null) return NotFound(new { title = "Add-on not found" });

        var evOk = await db.Events.AnyAsync(e => e.Id == request.EventId && e.TenantId == tenantContext.TenantId);
        if (!evOk) return NotFound(new { title = "Event not found" });

        var order = NewOrder(OrderType.AddOn, request.EventId, addOn.PriceAmount, addOn.PriceCurrency, request.Billing!);
        order.RelatedEntityId = addOn.Id;
        db.Orders.Add(order);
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

        // Nothing left to pay (the lower package already cost as much): activate without Stripe.
        if (amount <= 0)
        {
            await ActivateAsync(order.Id, null, null);
            return Ok(new { orderId = order.Id, subscriptionId = subscription?.Id, status = "paid", checkoutUrl = successUrl });
        }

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

        var eventId = await ActivateAsync(orderId, $"dev_{orderId:N}", null);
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
            // "completed" can arrive before the money does (SEPA and similar): then PaymentStatus is
            // "unpaid" and Stripe sends async_payment_succeeded once it is really paid.
            if (parsed.EventType is "checkout.session.completed" or "checkout.session.async_payment_succeeded"
                && parsed.PaymentStatus is not "unpaid"
                && parsed.Metadata.TryGetValue("orderId", out var orderIdStr)
                && Guid.TryParse(orderIdStr, out var orderId))
            {
                // Saves the processed-event row in the same SaveChanges as the activation.
                await ActivateAsync(orderId, parsed.SessionId, parsed.PaymentIntentId, parsed.AmountPaid);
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

    /// <summary>Activates a paid order and queues the confirmation email. Returns the event id.</summary>
    private async Task<Guid?> ActivateAsync(Guid orderId, string? sessionId, string? paymentIntentId, decimal? amountPaid = null)
    {
        var activated = await orders.ActivateAsync(orderId, sessionId, paymentIntentId, amountPaid);
        if (activated is null) return null;
        if (!activated.Confirm) return activated.EventId;
        try
        {
            BackgroundJob.Enqueue<HangfireJobRunner>(j => j.SendPurchaseConfirmation(orderId));
        }
        catch
        {
            // No Hangfire (tests, misconfiguration): send directly. The order is paid either way.
            try
            {
                await BackgroundJobs.SendPurchaseConfirmation(
                    db, emailSender, configuration["Frontend:Url"] ?? "http://localhost:3000", orderId);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Could not send the purchase confirmation for order {OrderId}", orderId);
            }
        }
        return activated.EventId;
    }
}
