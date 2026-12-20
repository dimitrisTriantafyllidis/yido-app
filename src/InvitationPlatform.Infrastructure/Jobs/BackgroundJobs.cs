using InvitationPlatform.Application.Common;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace InvitationPlatform.Infrastructure.Jobs;

public static class BackgroundJobs
{
    public static async Task ExpireEventsAndSubscriptions(
        ApplicationDbContext db,
        ILogger? logger = null,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;

        var expiredSubs = await db.Subscriptions
            .Where(s => s.Status == SubscriptionStatus.Active
                        && s.ExpiresAt != null
                        && s.ExpiresAt < now)
            .ToListAsync(ct);

        foreach (var sub in expiredSubs)
            sub.Status = SubscriptionStatus.Expired;

        var expiredEvents = await db.Events
            .Where(e => e.Status == EventStatus.Published
                        && e.ExpiresAt != null
                        && e.ExpiresAt < now)
            .ToListAsync(ct);

        foreach (var ev in expiredEvents)
            ev.Status = EventStatus.Expired;

        if (expiredSubs.Count > 0 || expiredEvents.Count > 0)
        {
            await db.SaveChangesAsync(ct);
            logger?.LogInformation(
                "Expired {Subs} subscriptions and {Events} events",
                expiredSubs.Count, expiredEvents.Count);
        }
    }

    public static async Task SendRsvpConfirmation(
        IEmailSender emailSender,
        string toEmail,
        string guestName,
        string eventTitle,
        bool attending,
        CancellationToken ct = default)
    {
        var status = attending ? "επιβεβαιώθηκε" : "καταχωρήθηκε (μη παρουσία)";
        var html = $"""
            <p>Γεια σας {System.Net.WebUtility.HtmlEncode(guestName)},</p>
            <p>Το RSVP σας για <strong>{System.Net.WebUtility.HtmlEncode(eventTitle)}</strong> {status}.</p>
            <p>— YIDO</p>
            """;
        await emailSender.SendAsync(toEmail, $"RSVP — {eventTitle}", html, ct);
    }

    public static async Task SendPasswordResetEmail(
        IEmailSender emailSender,
        string toEmail,
        string resetUrl,
        CancellationToken ct = default)
    {
        var html = $"""
            <p>Λάβαμε αίτημα επαναφοράς κωδικού.</p>
            <p><a href="{System.Net.WebUtility.HtmlEncode(resetUrl)}">Επαναφορά κωδικού</a></p>
            <p>Αν δεν κάνατε εσείς το αίτημα, αγνοήστε αυτό το email.</p>
            """;
        await emailSender.SendAsync(toEmail, "Επαναφορά κωδικού — YIDO", html, ct);
    }

    public static async Task SendEmailVerification(
        IEmailSender emailSender,
        string toEmail,
        string verifyUrl,
        CancellationToken ct = default)
    {
        var html = $"""
            <p>Καλωσήρθατε στο YIDO.</p>
            <p><a href="{System.Net.WebUtility.HtmlEncode(verifyUrl)}">Επιβεβαίωση email</a></p>
            """;
        await emailSender.SendAsync(toEmail, "Επιβεβαίωση email — YIDO", html, ct);
    }

    public static async Task SendWaitlistConfirmation(
        IEmailSender emailSender,
        string toEmail,
        string confirmUrl,
        string unsubscribeUrl,
        CancellationToken ct = default)
    {
        var html = $"""
            <p>Ευχαριστούμε για το ενδιαφέρον σας για το YIDO.</p>
            <p>Πατήστε για να επιβεβαιώσετε ότι θέλετε να σας ενημερώσουμε όταν ανοίξουμε:</p>
            <p><a href="{System.Net.WebUtility.HtmlEncode(confirmUrl)}">Επιβεβαίωση</a></p>
            <p style="font-size:12px;color:#777">Αν δεν το ζητήσατε εσείς, αγνοήστε αυτό το email.
            <a href="{System.Net.WebUtility.HtmlEncode(unsubscribeUrl)}">Διαγραφή από τη λίστα</a></p>
            """;
        await emailSender.SendAsync(toEmail, "Επιβεβαιώστε την εγγραφή σας — YIDO", html, ct);
    }

    /// <summary>
    /// Purchase confirmation (backlog §2.3). Also the customer's written copy of the withdrawal-right
    /// statement. The tax document is not mentioned: it waits for the provider decision.
    /// </summary>
    public static async Task SendPurchaseConfirmation(
        ApplicationDbContext db, IEmailSender emailSender, string frontendUrl, Guid orderId, CancellationToken ct = default)
    {
        var order = await db.Orders.IgnoreQueryFilters()
            .Include(o => o.Subscription).ThenInclude(s => s!.Package)
            .FirstOrDefaultAsync(o => o.Id == orderId, ct);
        if (order is null || order.Status != OrderStatus.Paid || order.ConfirmationSentAt is not null) return;

        var evt = await db.Events.IgnoreQueryFilters().FirstOrDefaultAsync(e => e.Id == order.EventId, ct);
        var owner = await db.UserTenants.IgnoreQueryFilters()
            .Where(ut => ut.TenantId == order.TenantId && ut.IsOwner)
            .Join(db.Users, ut => ut.UserId, u => u.Id, (_, u) => new { u.Email, u.FirstName })
            .FirstOrDefaultAsync(ct);
        if (string.IsNullOrWhiteSpace(owner?.Email)) return;

        var product = order.OrderType == OrderType.AddOn
            ? await db.AddOnProducts.Where(a => a.Id == order.RelatedEntityId).Select(a => a.DisplayName).FirstOrDefaultAsync(ct)
            : $"Πακέτο {order.Subscription?.Package.DisplayName}";
        var el = System.Globalization.CultureInfo.GetCultureInfo("el-GR");
        string Euro(decimal? value) => $"{(value ?? 0).ToString("N2", el)} €";
        static string H(string? value) => System.Net.WebUtility.HtmlEncode(value ?? "");

        var site = frontendUrl.TrimEnd('/');
        var eventUrl = $"{site}/dashboard/events/{order.EventId}";
        var share = evt is { Status: EventStatus.Published, Slug: not null }
            ? $"""<p>Η πρόσκλησή σας: <a href="{H($"{site}/e/{evt.Slug}")}">{H($"{site}/e/{evt.Slug}")}</a><br>Στείλτε τον σύνδεσμο με Viber, WhatsApp ή email, ή κατεβάστε το QR από τη σελίδα της εκδήλωσης.</p>"""
            : "<p>Όταν δημοσιεύσετε την πρόσκληση, θα πάρετε έναν σύνδεσμο και ένα QR για να τα στείλετε στους καλεσμένους σας.</p>";
        var waiver = order.WithdrawalWaiverAt is DateTime at
            ? $"""<p style="font-size:12px;color:#777">Στις {at.ToString("dd/MM/yyyy", el)} δηλώσατε: «{H(order.WithdrawalWaiverText)}»</p>"""
            : "";

        var html = $"""
            <p>Γεια σας {H(owner.FirstName)},</p>
            <p>Η αγορά σας ολοκληρώθηκε. Ευχαριστούμε!</p>
            <p><strong>{H(product)}</strong>{(evt is null ? "" : $" για «{H(evt.Title)}»")}<br>
            Σύνολο: <strong>{Euro(order.Amount)}</strong> (καθαρή αξία {Euro(order.NetAmount)}, ΦΠΑ {((order.VatRate ?? 0) * 100).ToString("0.##", el)}%: {Euro(order.VatAmount)})<br>
            Αριθμός παραγγελίας: {order.Id.ToString()[..8].ToUpperInvariant()}</p>
            <p><a href="{H(eventUrl)}">Άνοιγμα της εκδήλωσης</a></p>
            {share}
            <p>Απορίες; Δείτε τις <a href="{H($"{site}/help")}">συχνές ερωτήσεις</a>.</p>
            {waiver}
            """;
        await emailSender.SendAsync(owner.Email, $"Η αγορά σας στο YIDO — {product}", html, ct);

        order.ConfirmationSentAt = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public static async Task SendInvitationEmail(
        ApplicationDbContext db,
        IEmailSender emailSender,
        string frontendUrl,
        Guid guestId,
        ILogger? logger = null,
        CancellationToken ct = default)
    {
        var guest = await db.Guests
            .Include(g => g.Event)
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(g => g.Id == guestId && !g.IsDeleted, ct);

        if (guest is null)
        {
            logger?.LogWarning("SendInvitationEmail: Guest {GuestId} not found", guestId);
            return;
        }

        if (string.IsNullOrWhiteSpace(guest.Email))
        {
            logger?.LogWarning("SendInvitationEmail: Guest {GuestId} has no email", guestId);
            return;
        }

        var evt = guest.Event;
        if (evt is null || evt.IsDeleted || string.IsNullOrWhiteSpace(evt.Slug))
        {
            logger?.LogWarning("SendInvitationEmail: Event for guest {GuestId} not published or deleted", guestId);
            return;
        }

        var invitationUrl = $"{frontendUrl.TrimEnd('/')}/e/{evt.Slug}?t={guest.InviteToken}";
        var guestName = $"{guest.FirstName} {guest.LastName}".Trim();
        var eventTitle = evt.Title;
        var eventDate = evt.EventDate?.ToString("dd MMMM yyyy", new System.Globalization.CultureInfo("el-GR")) ?? "";

        var html = $"""
            <!DOCTYPE html>
            <html lang="el">
            <head><meta charset="UTF-8"></head>
            <body style="font-family: 'Segoe UI', Tahoma, sans-serif; line-height: 1.6; color: #1A1A18; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="text-align: center; margin-bottom: 30px;">
                    <h1 style="color: #2E5A4C; margin: 0; font-size: 24px;">Πρόσκληση</h1>
                </div>
                <p>Αγαπητέ/ή {System.Net.WebUtility.HtmlEncode(guestName)},</p>
                <p>Σας προσκαλούμε στο <strong>{System.Net.WebUtility.HtmlEncode(eventTitle)}</strong>{(string.IsNullOrEmpty(eventDate) ? "" : $" στις {eventDate}")}.</p>
                <p>Για να δείτε την πρόσκληση και να δηλώσετε συμμετοχή, πατήστε τον παρακάτω σύνδεσμο:</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="{System.Net.WebUtility.HtmlEncode(invitationUrl)}" 
                       style="display: inline-block; background-color: #2E5A4C; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 500;">
                        Δείτε την πρόσκληση
                    </a>
                </div>
                <p style="color: #5C5A54; font-size: 14px;">Αυτός ο σύνδεσμος είναι προσωπικός για εσάς.</p>
                <hr style="border: none; border-top: 1px solid #E8E5E0; margin: 30px 0;">
                <p style="color: #9C9A94; font-size: 12px; text-align: center;">— YIDO</p>
            </body>
            </html>
            """;

        await emailSender.SendAsync(guest.Email, $"Πρόσκληση — {eventTitle}", html, ct);

        guest.InvitationSentAt = DateTime.UtcNow;
        guest.InvitationSentVia = SentVia.Email;
        await db.SaveChangesAsync(ct);

        logger?.LogInformation("Sent invitation email to guest {GuestId} ({Email})", guestId, PiiMask.Email(guest.Email));
    }
}

/// <summary>Hangfire-activatable job methods (constructor DI).</summary>
public class HangfireJobRunner(
    ApplicationDbContext db,
    IEmailSender emailSender,
    IConfiguration configuration,
    ILogger<HangfireJobRunner> logger)
{
    private string FrontendUrl => configuration["Frontend:Url"] ?? "http://localhost:3000";

    public Task ExpireEventsAndSubscriptions() =>
        BackgroundJobs.ExpireEventsAndSubscriptions(db, logger);

    public Task SendRsvpConfirmationEmail(string toEmail, string guestName, string eventTitle, bool attending) =>
        BackgroundJobs.SendRsvpConfirmation(emailSender, toEmail, guestName, eventTitle, attending);

    public Task SendPasswordResetEmail(string toEmail, string resetUrl) =>
        BackgroundJobs.SendPasswordResetEmail(emailSender, toEmail, resetUrl);

    public Task SendEmailVerification(string toEmail, string verifyUrl) =>
        BackgroundJobs.SendEmailVerification(emailSender, toEmail, verifyUrl);

    public Task SendWaitlistConfirmation(string toEmail, string confirmUrl, string unsubscribeUrl) =>
        BackgroundJobs.SendWaitlistConfirmation(emailSender, toEmail, confirmUrl, unsubscribeUrl);

    public Task SendPurchaseConfirmation(Guid orderId) =>
        BackgroundJobs.SendPurchaseConfirmation(db, emailSender, FrontendUrl, orderId);

    public Task SendInvitationEmail(Guid guestId) =>
        BackgroundJobs.SendInvitationEmail(db, emailSender, FrontendUrl, guestId, logger);
}
