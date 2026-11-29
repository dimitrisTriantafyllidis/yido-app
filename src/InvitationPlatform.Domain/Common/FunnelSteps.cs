namespace InvitationPlatform.Domain.Common;

/// <summary>Funnel step names (backlog §2.8). Keep in sync with the admin KPI page.</summary>
public static class FunnelSteps
{
    public const string SignedUp = "signed_up";
    public const string EventCreated = "event_created";
    public const string InvitationCompleted = "invitation_completed";
    public const string Purchased = "purchased";
    public const string Published = "published";
    public const string FirstRsvp = "first_rsvp";
}
