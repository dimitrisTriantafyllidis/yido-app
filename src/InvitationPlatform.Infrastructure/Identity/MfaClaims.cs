using System.Security.Claims;

namespace InvitationPlatform.Infrastructure.Identity;

/// <summary>
/// Marks a sign-in session that passed two-factor authentication ("amr" = authentication
/// methods reference, RFC 8176). Admin rights require it.
/// </summary>
public static class MfaClaims
{
    public const string Type = "amr";
    public const string Mfa = "mfa";

    public static Claim Claim() => new(Type, Mfa);

    public static bool HasMfa(ClaimsPrincipal principal) => principal.HasClaim(Type, Mfa);
}
