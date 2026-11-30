namespace InvitationPlatform.Domain.Entities;

public enum GdprRequestType : byte { Access = 1, Deletion = 2, Rectification = 3, Portability = 4, Objection = 5, Other = 9 }
public enum GdprRequestStatus : byte { Open = 1, Done = 2, Rejected = 3 }

/// <summary>A data-protection request, logged so it is answered within the legal month (backlog §3).</summary>
public class GdprRequest
{
    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public Guid? TenantId { get; set; }
    public GdprRequestType Type { get; set; }
    public GdprRequestStatus Status { get; set; } = GdprRequestStatus.Open;
    public DateTime ReceivedAt { get; set; } = DateTime.UtcNow;
    /// <summary>GDPR art. 12(3): answer within one month.</summary>
    public DateTime DueAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public string? Notes { get; set; }
    public Guid? HandledByUserId { get; set; }
}
