namespace InvitationPlatform.Domain.Entities;

/// <summary>Marketing spend for one channel in one month, entered by hand; used to work out CAC (backlog §3).</summary>
public class AdSpendEntry
{
    public Guid Id { get; set; }
    /// <summary>"yyyy-MM".</summary>
    public string Month { get; set; } = string.Empty;
    /// <summary>Matches the utm_source customers arrive with, e.g. "instagram".</summary>
    public string Channel { get; set; } = string.Empty;
    public decimal AmountEur { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
