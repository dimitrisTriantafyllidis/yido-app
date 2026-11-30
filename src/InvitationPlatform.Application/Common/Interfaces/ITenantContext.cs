namespace InvitationPlatform.Application.Common.Interfaces;

public interface ITenantContext
{
    Guid? TenantId { get; }
    Guid? UserId { get; }
    bool IsAuthenticated { get; }
    bool IsSystemAdmin { get; }

    /// <summary>
    /// The user has the Admin role but this session has not passed two-factor authentication,
    /// so admin rights (and the tenant filter bypass) are withheld until it does.
    /// </summary>
    bool AdminMfaRequired { get; }

    /// <summary>
    /// An admin is "editing as" a customer (backlog §3). TenantId is the customer's, UserId stays the
    /// admin's (so audit entries carry the real person), and IsSystemAdmin is false: the admin sees
    /// exactly what the customer sees.
    /// </summary>
    bool IsImpersonating { get; }

    /// <summary>When the current impersonation ends (60 minutes after it started).</summary>
    DateTime? ImpersonationExpiresAt { get; }
}
