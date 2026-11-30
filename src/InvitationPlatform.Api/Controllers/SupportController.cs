using System.Net.Mail;
using InvitationPlatform.Application.Common;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Controllers;

/// <summary>"Report a problem" (backlog §3). Signed-in customers get tenant and event attached automatically.</summary>
[ApiController]
[Route("api/v1/support")]
public class SupportController(
    ApplicationDbContext db,
    ITenantContext tenantContext,
    ITurnstileService turnstile,
    IEmailSender emailSender,
    IConfiguration configuration,
    ILogger<SupportController> logger) : ControllerBase
{
    public record ReportProblemRequest(
        string? Email, string Message, Guid? EventId, string? PageUrl, string? TurnstileToken);

    [HttpPost("report")]
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Report([FromBody] ReportProblemRequest request)
    {
        var message = request.Message?.Trim() ?? "";
        if (message.Length is < 10 or > 4000)
            return BadRequest(new ProblemDetails { Title = "Describe the problem in 10 to 4,000 characters." });

        string email;
        Guid? userId = tenantContext.IsAuthenticated ? tenantContext.UserId : null;
        if (userId is not null)
        {
            email = await db.Users.Where(u => u.Id == userId).Select(u => u.Email!).FirstAsync();
        }
        else
        {
            // Anonymous reports (from /help) need an email to answer and the bot check.
            email = request.Email?.Trim() ?? "";
            if (!MailAddress.TryCreate(email, out var parsed) || parsed.Address != email || email.Length > 256)
                return BadRequest(new ProblemDetails { Title = "Please enter a valid email address." });
            if (turnstile.IsEnabled)
            {
                var (ok, _) = string.IsNullOrWhiteSpace(request.TurnstileToken)
                    ? (false, null)
                    : await turnstile.VerifyAsync(request.TurnstileToken, HttpContext.Connection.RemoteIpAddress?.ToString());
                if (!ok)
                    return BadRequest(new ProblemDetails { Title = "Please complete the security check.", Extensions = { ["code"] = "captcha_required" } });
            }
        }

        // Only attach an event the caller owns.
        Guid? eventId = null;
        if (request.EventId is Guid eid && tenantContext.TenantId is Guid tid
            && await db.Events.AnyAsync(e => e.Id == eid && e.TenantId == tid))
            eventId = eid;

        var report = new SupportRequest
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            UserId = userId,
            EventId = eventId,
            Email = email,
            Message = message,
            PageUrl = Clip(request.PageUrl, 500),
            UserAgent = Clip(Request.Headers.UserAgent.ToString(), 500)
        };
        db.SupportRequests.Add(report);
        await db.SaveChangesAsync();

        var supportEmail = configuration["Support:Email"];
        if (!string.IsNullOrWhiteSpace(supportEmail))
        {
            try
            {
                await emailSender.SendAsync(supportEmail, $"[YIDO] Αναφορά προβλήματος {report.Id.ToString()[..8]}",
                    $"<p>Νέα αναφορά προβλήματος στο admin → Υποστήριξη.</p><p>Σελίδα: {System.Net.WebUtility.HtmlEncode(report.PageUrl ?? "-")}</p>");
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Could not notify support about report {Id} from {Email}", report.Id, PiiMask.Email(email));
            }
        }

        return Ok(new { report.Id });
    }

    private static string? Clip(string? value, int max) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim()[..Math.Min(value.Trim().Length, max)];
}
