using InvitationPlatform.Domain.Common;
using InvitationPlatform.Domain.Enums;

namespace InvitationPlatform.Domain.Entities;

public class Order : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }
    public Guid? SubscriptionId { get; set; }
    public OrderType OrderType { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "EUR";
    public OrderStatus Status { get; set; } = OrderStatus.Pending;
    public string? StripeSessionId { get; set; }
    public string? StripePaymentIntentId { get; set; }
    /// <summary>For add-on orders: AddOnProduct Id.</summary>
    public Guid? RelatedEntityId { get; set; }
    public DateTime? PaidAt { get; set; }
    public DateTime? RefundedAt { get; set; }
    /// <summary>Terms version the customer accepted at checkout, and when (backlog §2.7).</summary>
    public string? TermsVersion { get; set; }
    public DateTime? TermsAcceptedAt { get; set; }
    /// <summary>The event this order is for.</summary>
    public Guid? EventId { get; set; }

    // VAT (backlog §2.3). Amount includes VAT; these are null only on orders from before 20/12/2026.
    public decimal? NetAmount { get; set; }
    public decimal? VatAmount { get; set; }
    public decimal? VatRate { get; set; }

    // Billing. A receipt needs the country and name; an invoice (WantsInvoice) needs the rest.
    public string? BillingCountry { get; set; }
    public string? BillingName { get; set; }
    public bool WantsInvoice { get; set; }
    public string? CompanyName { get; set; }
    /// <summary>ΑΦΜ.</summary>
    public string? VatNumber { get; set; }
    /// <summary>ΔΟΥ.</summary>
    public string? TaxOffice { get; set; }
    public string? BillingAddress { get; set; }

    /// <summary>The exact withdrawal-right text the customer agreed to, and when.</summary>
    public string? WithdrawalWaiverText { get; set; }
    public DateTime? WithdrawalWaiverAt { get; set; }
    public DateTime? ConfirmationSentAt { get; set; }

    public Tenant Tenant { get; set; } = null!;
    public Subscription? Subscription { get; set; }
}
