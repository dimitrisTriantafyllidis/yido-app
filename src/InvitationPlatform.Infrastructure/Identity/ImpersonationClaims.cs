using System.Globalization;
using System.Security.Claims;

namespace InvitationPlatform.Infrastructure.Identity;

/// <summary>Cookie claims for admin impersonation (backlog §3).</summary>
public static class ImpersonationClaims
{
    public const string TenantId = "ImpersonatedTenantId";
    public const string StartedAt = "ImpersonationStartedAt";
    public const string Reason = "ImpersonationReason";
    public static readonly TimeSpan MaxDuration = TimeSpan.FromMinutes(60);

    public static DateTime? StartedAtOf(ClaimsPrincipal user) =>
        DateTime.TryParse(user.FindFirstValue(StartedAt), CultureInfo.InvariantCulture,
            DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var t) ? t : null;
}
