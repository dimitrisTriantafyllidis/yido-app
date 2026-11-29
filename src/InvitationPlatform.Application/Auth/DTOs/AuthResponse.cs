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
    bool AdminMfaRequired = false
);

public record TenantInfo(
    Guid TenantId,
    string Name,
    string Slug,
    string Role,
    bool IsOwner
);
