namespace InvitationPlatform.Domain.Enums;

/// <summary>
/// Package tiers. Stored values 1–3 match the old Mini/Digital/Video rows, so existing
/// subscriptions and template MinPackageTier values keep their meaning without a schema change.
/// </summary>
public enum PackageTier : byte
{
    Free = 0,
    Silver = 1,
    Gold = 2,
    Platinum = 3
}
