using InvitationPlatform.Domain.Enums;

namespace InvitationPlatform.Domain.Catalog;

/// <summary>
/// The package catalog (Production Readiness Guide §4, decided 29/11/2026).
/// The seeder syncs this into the database on every start.
/// </summary>
public static class PackageCatalog
{
    public static readonly Guid FreeId = Guid.Parse("00000000-0000-0000-0000-000000000400");
    public static readonly Guid SilverId = Guid.Parse("00000000-0000-0000-0000-000000000401");
    public static readonly Guid GoldId = Guid.Parse("00000000-0000-0000-0000-000000000402");
    public static readonly Guid PlatinumId = Guid.Parse("00000000-0000-0000-0000-000000000403");

    /// <summary>Days a Free invitation stays published.</summary>
    public const int FreePublishDays = 30;

    /// <summary>Paid access ends this many months after the event date.</summary>
    public const int MonthsAfterEvent = 3;

    /// <summary>Furthest an event date may be set ahead.</summary>
    public const int MaxMonthsAhead = 12;

    /// <summary>Date changes an owner can make before support has to do it.</summary>
    public const int FreeDateChanges = 2;

    public static readonly (string Key, string Name, string Category, FeatureValueType Type)[] Features =
    [
        ("custom_slug", "Custom URL slug", "invitation", FeatureValueType.Boolean),
        ("rsvp_full", "Full RSVP (meal, questions, +1)", "rsvp", FeatureValueType.Boolean),
        ("max_guests", "Maximum invited people", "guests", FeatureValueType.Integer),
        ("gallery", "Photo gallery", "media", FeatureValueType.Boolean),
        ("max_photos", "Maximum gallery photos", "media", FeatureValueType.Integer),
        ("video_section", "Video section (YouTube/Vimeo link)", "media", FeatureValueType.Boolean),
        ("background_audio", "Background audio", "media", FeatureValueType.Boolean),
        ("qr_code", "QR code generation", "sharing", FeatureValueType.Boolean),
        ("gift_list", "Gift list / IBAN", "features", FeatureValueType.Boolean),
        ("custom_colors", "Custom color palette", "design", FeatureValueType.Boolean),
        ("custom_fonts", "Custom font selection", "design", FeatureValueType.String),
        ("premium_templates", "Premium templates", "design", FeatureValueType.Boolean),
        ("printable_upload", "Printable invitation upload", "media", FeatureValueType.Boolean),
        ("guest_photo_uploads", "Guest photo uploads via QR", "media", FeatureValueType.Boolean),
        ("excel_export", "Excel export", "data", FeatureValueType.Boolean),
        ("max_emails", "Emails to guests", "notifications", FeatureValueType.Integer),
        ("seating_plan", "Reception seating / table management", "guests", FeatureValueType.Boolean),
        ("remove_branding", "No \"Made with YIDO\" footer", "design", FeatureValueType.Boolean),
        ("publish_days", "Days published (Free only)", "lifecycle", FeatureValueType.Integer),
        ("max_storage_mb", "Media storage per event (MB)", "media", FeatureValueType.Integer),
    ];

    /// <summary>Features removed from the catalog; the seeder deletes them.</summary>
    public static readonly string[] RetiredFeatures = ["event_duration_months"];

    public sealed record PackageDefinition(
        Guid Id, string Name, string DisplayName, string Description, PackageTier Tier, decimal Price,
        IReadOnlyDictionary<string, object?> Values);

    public static readonly PackageDefinition[] Packages =
    [
        new(FreeId, "free", "Free", "Δωρεάν πρόσκληση για μικρές εκδηλώσεις, online για 30 ημέρες",
            PackageTier.Free, 0m, Values(
                guests: 30, rsvpFull: false, slug: false, colors: false, fonts: "none", premium: false,
                export: false, seating: false, emails: 0, gallery: false, photos: 0, video: false,
                audio: false, giftList: false, printable: false, branding: false, publishDays: FreePublishDays, storageMb: 25)),
        new(SilverId, "silver", "Silver", "Η ψηφιακή πρόσκληση με RSVP, QR και λίστα δώρων",
            PackageTier.Silver, 49m, Values(
                guests: 100, rsvpFull: false, slug: false, colors: false, fonts: "none", premium: false,
                export: false, seating: false, emails: 100, gallery: false, photos: 0, video: false,
                audio: false, giftList: true, printable: false, branding: false, publishDays: null, storageMb: 50)),
        new(GoldId, "gold", "Gold", "Η πλήρης ψηφιακή πρόσκληση με όλα τα εργαλεία",
            PackageTier.Gold, 119m, Values(
                guests: 300, rsvpFull: true, slug: true, colors: true, fonts: "limited", premium: false,
                export: true, seating: true, emails: 300, gallery: true, photos: 20, video: false,
                audio: false, giftList: true, printable: true, branding: true, publishDays: null, storageMb: 200)),
        new(PlatinumId, "platinum", "Platinum", "Η premium εμπειρία με video, μουσική και premium templates",
            PackageTier.Platinum, 199m, Values(
                guests: 1000, rsvpFull: true, slug: true, colors: true, fonts: "full", premium: true,
                export: true, seating: true, emails: 1000, gallery: true, photos: 50, video: true,
                audio: true, giftList: true, printable: true, branding: true, publishDays: null, storageMb: 500)),
    ];

    private static Dictionary<string, object?> Values(
        int guests, bool rsvpFull, bool slug, bool colors, string fonts, bool premium, bool export,
        bool seating, int emails, bool gallery, int photos, bool video, bool audio, bool giftList,
        bool printable, bool branding, int? publishDays, int storageMb) => new()
    {
        ["max_guests"] = guests,
        ["rsvp_full"] = rsvpFull,
        ["custom_slug"] = slug,
        ["custom_colors"] = colors,
        ["custom_fonts"] = fonts,
        ["premium_templates"] = premium,
        ["excel_export"] = export,
        ["seating_plan"] = seating,
        ["max_emails"] = emails,
        ["gallery"] = gallery,
        ["max_photos"] = photos,
        ["video_section"] = video,
        ["background_audio"] = audio,
        ["qr_code"] = true,
        ["gift_list"] = giftList,
        ["printable_upload"] = printable,
        // Guest uploads are the 29€ add-on and hidden at launch: never part of a package.
        ["guest_photo_uploads"] = false,
        ["remove_branding"] = branding,
        ["publish_days"] = publishDays,
        ["max_storage_mb"] = storageMb,
    };
}
