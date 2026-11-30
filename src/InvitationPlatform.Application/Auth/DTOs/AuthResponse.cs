namespace InvitationPlatform.Application.Auth.DTOs;

public record AuthResponse(
    Guid UserId,
    string Email,
    string FirstName,
    string LastName,
    string Locale,
    bool IsSystemAdmin,
    TenantInfo? CurrentTenant,
    bool EmailConfirmed = true,
    bool MfaEnabled = false,
    /// <summary>Admin who must set up or pass 2FA before admin pages work.</summary>
    bool AdminMfaRequired = false,
    /// <summary>Set while an admin is "editing as" this tenant (backlog §3).</summary>
    ImpersonationInfo? Impersonation = null
);

public record ImpersonationInfo(Guid TenantId, string TenantName, string? Reason, DateTime ExpiresAt);

public record TenantInfo(
    Guid TenantId,
    string Name,
    string Slug,
    string Role,
    bool IsOwner
);
