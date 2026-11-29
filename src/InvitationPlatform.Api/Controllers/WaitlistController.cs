using System.Globalization;
using System.Net.Mail;
using System.Text;
using Hangfire;
using InvitationPlatform.Application.Common;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Infrastructure.Jobs;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Controllers;

/// <summary>
/// Pre-launch waitlist (backlog §2.8) with double opt-in (§2.7): an entry counts only after the
/// email link is opened, and every email carries an unsubscribe link.
/// </summary>
[ApiController]
[Route("api/v1/waitlist")]
public class WaitlistController(
    ApplicationDbContext db,
    ITurnstileService turnstile,
    IEmailSender emailSender,
    IConfiguration configuration,
    ITenantContext tenantContext,
    ILogger<WaitlistController> logger) : ControllerBase
{
    public record JoinWaitlistRequest(
        string Email,
        string? EventType,
        string? EventMonth,
        bool AcceptPrivacy,
        string? TurnstileToken,
        string? UtmSource = null,
        string? UtmMedium = null,
        string? UtmCampaign = null,
        string Locale = "el");

    public record WaitlistTokenRequest(string Token);

    [HttpPost]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Join([FromBody] JoinWaitlistRequest request)
    {
        var email = request.Email?.Trim() ?? "";
        if (email.Length is 0 or > 256 || !MailAddress.TryCreate(email, out var parsed) || parsed.Address != email)
            return BadRequest(new ProblemDetails { Title = "Please enter a valid email address." });
        if (!request.AcceptPrivacy)
            return BadRequest(new ProblemDetails
            {
                Title = "You need to accept the privacy policy.",
                Extensions = { ["code"] = "terms_required" }
            });
        if (request.EventMonth is not null
            && !DateTime.TryParseExact(request.EventMonth, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            return BadRequest(new ProblemDetails { Title = "Event month must look like 2027-06." });

        if (turnstile.IsEnabled)
        {
            if (string.IsNullOrWhiteSpace(request.TurnstileToken))
                return BadRequest(new ProblemDetails { Title = "Please complete the security check.", Extensions = { ["code"] = "captcha_required" } });
            var (ok, _) = await turnstile.VerifyAsync(request.TurnstileToken, HttpContext.Connection.RemoteIpAddress?.ToString());
            if (!ok)
                return BadRequest(new ProblemDetails { Title = "The security check failed. Please try again.", Extensions = { ["code"] = "captcha_required" } });
        }

        var entry = await db.WaitlistEntries.FirstOrDefaultAsync(w => w.Email == email);
        if (entry is null)
        {
            entry = new WaitlistEntry { Id = Guid.NewGuid(), Email = email };
            db.WaitlistEntries.Add(entry);
        }
        else if (entry.UnsubscribedAt is not null)
        {
            // Signing up again after unsubscribing starts a fresh opt-in.
            entry.UnsubscribedAt = null;
            entry.ConfirmedAt = null;
            entry.Token = Guid.NewGuid().ToString("N");
        }

        entry.EventType = Trim(request.EventType, 50);
        entry.EventMonth = request.EventMonth;
        entry.Locale = request.Locale is "en" ? "en" : "el";
        entry.ConsentVersion = configuration["Legal:TermsVersion"];
        entry.UtmSource ??= Trim(request.UtmSource, 100);
        entry.UtmMedium ??= Trim(request.UtmMedium, 100);
        entry.UtmCampaign ??= Trim(request.UtmCampaign, 100);
        await db.SaveChangesAsync();

        if (entry.ConfirmedAt is null)
            await SendConfirmationAsync(entry);

        // Same answer for new, pending and confirmed addresses, so the list cannot be probed.
        return Ok(new { message = "Check your email to confirm." });
    }

    [HttpPost("confirm")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Confirm([FromBody] WaitlistTokenRequest request)
    {
        var entry = await FindByTokenAsync(request.Token);
        if (entry is null) return NotFound(new ProblemDetails { Title = "This link is not valid." });
        if (entry.UnsubscribedAt is null)
        {
            entry.ConfirmedAt ??= DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        return Ok(new { confirmed = entry.ConfirmedAt is not null });
    }

    [HttpPost("unsubscribe")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Unsubscribe([FromBody] WaitlistTokenRequest request)
    {
        var entry = await FindByTokenAsync(request.Token);
        if (entry is null) return NotFound(new ProblemDetails { Title = "This link is not valid." });
        entry.UnsubscribedAt ??= DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Ok(new { unsubscribed = true });
    }

    /// <summary>Confirmed, subscribed entries as CSV, for admins.</summary>
    [HttpGet("export.csv")]
    [Authorize]
    public async Task<IActionResult> Export()
    {
        if (!tenantContext.IsSystemAdmin) return Forbid();

        var rows = await db.WaitlistEntries
            .Where(w => w.ConfirmedAt != null && w.UnsubscribedAt == null)
            .OrderBy(w => w.ConfirmedAt)
            .ToListAsync();

        var csv = new StringBuilder("Email,EventType,EventMonth,Locale,ConfirmedAt,UtmSource,UtmMedium,UtmCampaign\n");
        foreach (var w in rows)
        {
            csv.AppendJoin(',', new[]
            {
                w.Email, w.EventType, w.EventMonth, w.Locale, w.ConfirmedAt?.ToString("O"),
                w.UtmSource, w.UtmMedium, w.UtmCampaign
            }.Select(Csv)).Append('\n');
        }
        // BOM so Excel opens Greek text correctly.
        return File(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv.ToString())).ToArray(),
            "text/csv; charset=utf-8", $"waitlist-{DateTime.UtcNow:yyyyMMdd}.csv");
    }

    private Task<WaitlistEntry?> FindByTokenAsync(string? token) =>
        string.IsNullOrWhiteSpace(token) || token.Length > 64
            ? Task.FromResult<WaitlistEntry?>(null)
            : db.WaitlistEntries.FirstOrDefaultAsync(w => w.Token == token);

    private async Task SendConfirmationAsync(WaitlistEntry entry)
    {
        var frontend = (configuration["Frontend:Url"] ?? "http://localhost:3000").TrimEnd('/');
        var confirmUrl = $"{frontend}/waitlist/confirm?token={entry.Token}";
        var unsubscribeUrl = $"{frontend}/waitlist/unsubscribe?token={entry.Token}";
        try
        {
            BackgroundJob.Enqueue<HangfireJobRunner>(j => j.SendWaitlistConfirmation(entry.Email, confirmUrl, unsubscribeUrl));
        }
        catch
        {
            try
            {
                await BackgroundJobs.SendWaitlistConfirmation(emailSender, entry.Email, confirmUrl, unsubscribeUrl);
            }
            catch (Exception ex)
            {
                // The entry is saved; signing up again re-sends the link.
                logger.LogError(ex, "Could not send the waitlist confirmation to {Email}", PiiMask.Email(entry.Email));
            }
        }
    }

    private static string? Trim(string? value, int max) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim()[..Math.Min(value.Trim().Length, max)];

    /// <summary>Quotes a CSV field and neutralises formulas (=, +, -, @) so Excel does not run them.</summary>
    private static string Csv(string? value)
    {
        if (string.IsNullOrEmpty(value)) return "";
        if (value[0] is '=' or '+' or '-' or '@') value = "'" + value;
        return $"\"{value.Replace("\"", "\"\"")}\"";
    }
}
