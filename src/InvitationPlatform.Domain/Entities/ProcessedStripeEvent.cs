namespace InvitationPlatform.Domain.Entities;

/// <summary>
/// A Stripe webhook event that has already been handled. Stripe retries and can
/// deliver the same event more than once; the primary key on <see cref="StripeEventId"/>
/// makes sure an order is only activated once.
/// </summary>
public class ProcessedStripeEvent
{
    public string StripeEventId { get; set; } = string.Empty;
    public string EventType { get; set; } = string.Empty;
    public DateTime ProcessedAt { get; set; } = DateTime.UtcNow;
}
