namespace InvitationPlatform.Domain.Entities;

/// <summary>
/// Someone who asked to hear when YIDO opens (backlog §2.8). Double opt-in: the entry only counts
/// once the email link is opened (<see cref="ConfirmedAt"/>). Not tenant-owned.
/// </summary>
public class WaitlistEntry
{
    public Guid Id { get; set; }
    public string Email { get; set; } = string.Empty;
    /// <summary>Wedding, Baptism, Birthday, ... as typed in the form (free text, short).</summary>
    public string? EventType { get; set; }
    /// <summary>Planned event month, "yyyy-MM".</summary>
    public string? EventMonth { get; set; }
    public string Locale { get; set; } = "el";
    /// <summary>Secret token in the confirm and unsubscribe links.</summary>
    public string Token { get; set; } = Guid.NewGuid().ToString("N");
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ConfirmedAt { get; set; }
    public DateTime? UnsubscribedAt { get; set; }
    /// <summary>Privacy policy version shown when they signed up.</summary>
    public string? ConsentVersion { get; set; }
    public string? UtmSource { get; set; }
    public string? UtmMedium { get; set; }
    public string? UtmCampaign { get; set; }
}
