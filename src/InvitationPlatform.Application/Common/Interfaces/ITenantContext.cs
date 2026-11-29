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
}
