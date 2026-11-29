namespace InvitationPlatform.Domain.Entities;

/// <summary>
/// One step of the customer funnel (backlog §2.8): signed_up, event_created, invitation_completed,
/// purchased, published, first_rsvp. Holds no personal data, only ids and a timestamp, so it
/// works without analytics consent and feeds the admin KPI page.
/// </summary>
public class FunnelEvent
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public Guid? TenantId { get; set; }
    public Guid? EventId { get; set; }
    /// <summary>Distinguishes repeatable steps (the order id for "purchased"); empty for one-off steps.</summary>
    public string Key { get; set; } = string.Empty;
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;
    /// <summary>Small extra detail, e.g. the package for "purchased".</summary>
    public string? Detail { get; set; }
}
