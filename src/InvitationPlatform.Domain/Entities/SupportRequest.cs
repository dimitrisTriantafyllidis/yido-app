namespace InvitationPlatform.Domain.Entities;

public enum SupportRequestStatus : byte { New = 1, InProgress = 2, Resolved = 3 }

/// <summary>"Report a problem" from the app (backlog §3), with the context support needs.</summary>
public class SupportRequest
{
    public Guid Id { get; set; }
    public Guid? TenantId { get; set; }
    public Guid? UserId { get; set; }
    public Guid? EventId { get; set; }
    public string Email { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? PageUrl { get; set; }
    public string? UserAgent { get; set; }
    public SupportRequestStatus Status { get; set; } = SupportRequestStatus.New;
    /// <summary>Minutes spent by support; feeds "support minutes per paid event" on the KPI page.</summary>
    public int MinutesSpent { get; set; }
    public string? AdminNotes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAt { get; set; }
}
