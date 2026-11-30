using System.Globalization;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Common;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Controllers;

/// <summary>
/// Admin operations screens (backlog §3): waitlist, GDPR request log, support requests,
/// ad spend and the KPI page.
/// </summary>
[ApiController]
[Route("api/v1/admin")]
[Authorize]
public class AdminOpsController(ApplicationDbContext db, ITenantContext tenantContext, IAuditService audit) : ControllerBase
{
    private IActionResult? AdminGuard()
    {
        if (tenantContext.IsSystemAdmin) return null;
        if (tenantContext.AdminMfaRequired)
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Title = "Two-factor authentication is required for admin access.",
                Status = StatusCodes.Status403Forbidden,
                Extensions = { ["code"] = "admin_mfa_required" }
            });
        return Forbid();
    }

    // ------------------------------------------------------------------ waitlist

    [HttpGet("waitlist")]
    public async Task<IActionResult> GetWaitlist([FromQuery] string? q, [FromQuery] int page = 1, [FromQuery] int pageSize = 50)
    {
        if (AdminGuard() is { } f) return f;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var query = db.WaitlistEntries.AsQueryable();
        if (!string.IsNullOrWhiteSpace(q)) query = query.Where(w => w.Email.Contains(q));

        var counts = new
        {
            total = await db.WaitlistEntries.CountAsync(),
            confirmed = await db.WaitlistEntries.CountAsync(w => w.ConfirmedAt != null && w.UnsubscribedAt == null),
            pending = await db.WaitlistEntries.CountAsync(w => w.ConfirmedAt == null && w.UnsubscribedAt == null),
            unsubscribed = await db.WaitlistEntries.CountAsync(w => w.UnsubscribedAt != null)
        };
        var total = await query.CountAsync();
        var items = await query.OrderByDescending(w => w.CreatedAt)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(w => new { w.Id, w.Email, w.EventType, w.EventMonth, w.CreatedAt, w.ConfirmedAt, w.UnsubscribedAt, w.UtmSource })
            .ToListAsync();
        return Ok(new { items, total, page, pageSize, counts });
    }

    // ------------------------------------------------------------------ GDPR request log

    public record GdprRequestInput(string Email, GdprRequestType Type, DateTime? ReceivedAt, string? Notes);
    public record GdprRequestUpdate(GdprRequestStatus Status, string? Notes);

    [HttpGet("gdpr-requests")]
    public async Task<IActionResult> GetGdprRequests([FromQuery] GdprRequestStatus? status)
    {
        if (AdminGuard() is { } f) return f;
        var query = db.GdprRequests.AsQueryable();
        if (status.HasValue) query = query.Where(r => r.Status == status);
        var items = await query.OrderBy(r => r.Status).ThenBy(r => r.DueAt).Take(500).ToListAsync();
        var now = DateTime.UtcNow;
        return Ok(items.Select(r => new
        {
            r.Id, r.Email, r.TenantId, Type = r.Type.ToString(), Status = r.Status.ToString(),
            r.ReceivedAt, r.DueAt, r.CompletedAt, r.Notes,
            Overdue = r.Status == GdprRequestStatus.Open && r.DueAt < now
        }));
    }

    [HttpPost("gdpr-requests")]
    public async Task<IActionResult> CreateGdprRequest([FromBody] GdprRequestInput input)
    {
        if (AdminGuard() is { } f) return f;
        var email = input.Email?.Trim() ?? "";
        if (email.Length is 0 or > 256 || !email.Contains('@'))
            return BadRequest(new ProblemDetails { Title = "A valid email is required." });

        var received = input.ReceivedAt is DateTime r ? AdminDates.AsUtc(r) : DateTime.UtcNow;
        var tenantId = await db.UserTenants
            .Where(ut => db.Users.Any(u => u.Id == ut.UserId && u.Email == email))
            .Select(ut => (Guid?)ut.TenantId).FirstOrDefaultAsync();

        var request = new GdprRequest
        {
            Id = Guid.NewGuid(), Email = email, Type = input.Type, ReceivedAt = received,
            DueAt = received.AddMonths(1), Notes = input.Notes, TenantId = tenantId
        };
        db.GdprRequests.Add(request);
        await db.SaveChangesAsync();
        await audit.LogAsync("admin.gdpr_request_logged", actorUserId: tenantContext.UserId, tenantId: tenantId,
            entityType: "GdprRequest", entityId: request.Id.ToString(), details: request.Type.ToString());
        return Ok(new { request.Id, request.DueAt });
    }

    [HttpPut("gdpr-requests/{id:guid}")]
    public async Task<IActionResult> UpdateGdprRequest(Guid id, [FromBody] GdprRequestUpdate input)
    {
        if (AdminGuard() is { } f) return f;
        var request = await db.GdprRequests.FindAsync(id);
        if (request is null) return NotFound();
        request.Status = input.Status;
        request.Notes = input.Notes;
        request.HandledByUserId = tenantContext.UserId;
        request.CompletedAt = input.Status == GdprRequestStatus.Open ? null : request.CompletedAt ?? DateTime.UtcNow;
        await db.SaveChangesAsync();
        await audit.LogAsync("admin.gdpr_request_updated", actorUserId: tenantContext.UserId, tenantId: request.TenantId,
            entityType: "GdprRequest", entityId: id.ToString(), details: input.Status.ToString());
        return Ok();
    }

    // ------------------------------------------------------------------ support requests

    public record SupportUpdate(SupportRequestStatus Status, int MinutesSpent, string? AdminNotes);

    [HttpGet("support-requests")]
    public async Task<IActionResult> GetSupportRequests([FromQuery] SupportRequestStatus? status)
    {
        if (AdminGuard() is { } f) return f;
        var query = db.SupportRequests.AsQueryable();
        if (status.HasValue) query = query.Where(r => r.Status == status);
        var rows = await query.OrderBy(r => r.Status).ThenByDescending(r => r.CreatedAt).Take(500).ToListAsync();
        var tenantIds = rows.Where(r => r.TenantId != null).Select(r => r.TenantId!.Value).Distinct().ToList();
        var tenants = await db.Tenants.IgnoreQueryFilters().Where(t => tenantIds.Contains(t.Id)).ToDictionaryAsync(t => t.Id, t => t.Name);
        return Ok(rows.Select(r => new
        {
            r.Id, r.Email, r.TenantId,
            TenantName = r.TenantId is Guid t && tenants.TryGetValue(t, out var n) ? n : null,
            r.EventId, r.Message, r.PageUrl, r.UserAgent, Status = r.Status.ToString(),
            r.MinutesSpent, r.AdminNotes, r.CreatedAt, r.ResolvedAt
        }));
    }

    [HttpPut("support-requests/{id:guid}")]
    public async Task<IActionResult> UpdateSupportRequest(Guid id, [FromBody] SupportUpdate input)
    {
        if (AdminGuard() is { } f) return f;
        var request = await db.SupportRequests.FindAsync(id);
        if (request is null) return NotFound();
        request.Status = input.Status;
        request.MinutesSpent = Math.Clamp(input.MinutesSpent, 0, 10_000);
        request.AdminNotes = input.AdminNotes;
        request.ResolvedAt = input.Status == SupportRequestStatus.Resolved ? request.ResolvedAt ?? DateTime.UtcNow : null;
        await db.SaveChangesAsync();
        return Ok();
    }

    // ------------------------------------------------------------------ ad spend

    public record AdSpendInput(string Month, string Channel, decimal AmountEur);

    [HttpGet("ad-spend")]
    public async Task<IActionResult> GetAdSpend()
    {
        if (AdminGuard() is { } f) return f;
        return Ok(await db.AdSpendEntries.OrderByDescending(a => a.Month).ThenBy(a => a.Channel)
            .Select(a => new { a.Id, a.Month, a.Channel, a.AmountEur }).ToListAsync());
    }

    /// <summary>Sets the spend for a month and channel (0 removes it).</summary>
    [HttpPut("ad-spend")]
    public async Task<IActionResult> SetAdSpend([FromBody] AdSpendInput input)
    {
        if (AdminGuard() is { } f) return f;
        if (!DateTime.TryParseExact(input.Month, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            return BadRequest(new ProblemDetails { Title = "Month must look like 2027-03." });
        var channel = input.Channel?.Trim().ToLowerInvariant() ?? "";
        if (channel.Length is 0 or > 100 || input.AmountEur < 0)
            return BadRequest(new ProblemDetails { Title = "Give a channel and an amount of 0 or more." });

        var entry = await db.AdSpendEntries.FirstOrDefaultAsync(a => a.Month == input.Month && a.Channel == channel);
        if (input.AmountEur == 0)
        {
            if (entry is not null) db.AdSpendEntries.Remove(entry);
        }
        else
        {
            entry ??= db.AdSpendEntries.Add(new AdSpendEntry { Id = Guid.NewGuid(), Month = input.Month, Channel = channel }).Entity;
            entry.AmountEur = input.AmountEur;
            entry.UpdatedAt = DateTime.UtcNow;
        }
        await db.SaveChangesAsync();
        return Ok();
    }

    // ------------------------------------------------------------------ KPIs

    /// <summary>
    /// The weekly-review numbers (backlog §3) for [from, to). Defaults to the last 30 days.
    /// Partner sales are not available until the partner feature exists (§2.8).
    /// </summary>
    [HttpGet("kpis")]
    public async Task<IActionResult> GetKpis([FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        if (AdminGuard() is { } f) return f;
        // "to" is the last day included.
        var end = to is DateTime t ? AdminDates.AsUtc(t).Date.AddDays(1) : DateTime.UtcNow.Date.AddDays(1);
        var start = from is DateTime f0 ? AdminDates.AsUtc(f0).Date : end.AddDays(-30);

        var steps = await db.FunnelEvents
            .Where(e => e.OccurredAt >= start && e.OccurredAt < end)
            .GroupBy(e => e.Name)
            .Select(g => new { Name = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Name, x => x.Count);
        int Step(string n) => steps.TryGetValue(n, out var c) ? c : 0;

        var paid = await db.Orders
            .Where(o => o.Status == OrderStatus.Paid && o.PaidAt >= start && o.PaidAt < end)
            .Select(o => new
            {
                o.Id, o.TenantId, o.Amount, o.OrderType, o.PaidAt,
                PackageName = o.Subscription != null ? o.Subscription.Package.DisplayName : null,
                SubscriptionEventId = o.Subscription != null ? (Guid?)o.Subscription.EventId : null
            })
            .ToListAsync();

        // Add-on orders find their event through the "purchased" funnel step (key = order id).
        var orderKeys = paid.Select(o => o.Id.ToString()).ToList();
        var orderEvents = await db.FunnelEvents
            .Where(e => e.Name == FunnelSteps.Purchased && orderKeys.Contains(e.Key) && e.EventId != null)
            .ToDictionaryAsync(e => e.Key, e => e.EventId!.Value);
        Guid? EventOf(Guid orderId, Guid? subEvent) =>
            subEvent ?? (orderEvents.TryGetValue(orderId.ToString(), out var ev) ? ev : null);

        var byPackage = paid.Where(o => o.OrderType != OrderType.AddOn)
            .GroupBy(o => o.PackageName ?? "?")
            .Select(g => new { package = g.Key, orders = g.Count(), revenue = g.Sum(o => o.Amount) })
            .OrderByDescending(x => x.revenue).ToList();

        var perEvent = paid
            .Select(o => new { o, EventId = EventOf(o.Id, o.SubscriptionEventId) })
            .Where(x => x.EventId != null)
            .GroupBy(x => x.EventId!.Value)
            .Select(g => new
            {
                Packages = g.Where(x => x.o.OrderType != OrderType.AddOn).Sum(x => x.o.Amount),
                All = g.Sum(x => x.o.Amount)
            }).ToList();
        var paidEvents = perEvent.Count;

        var refunds = await db.Orders
            .Where(o => o.Status == OrderStatus.Refunded && o.RefundedAt >= start && o.RefundedAt < end)
            .Select(o => o.Amount).ToListAsync();

        var supportMinutes = await db.SupportRequests
            .Where(r => r.CreatedAt >= start && r.CreatedAt < end)
            .SumAsync(r => (int?)r.MinutesSpent) ?? 0;

        // CAC per channel and month: spend / customers from that channel who paid for the first time that month.
        var spend = await db.AdSpendEntries.ToListAsync();
        var firstPaid = await db.Orders
            .Where(o => o.Status == OrderStatus.Paid && o.PaidAt != null)
            .GroupBy(o => o.TenantId)
            .Select(g => new { TenantId = g.Key, FirstPaidAt = g.Min(o => o.PaidAt!.Value) })
            .ToListAsync();
        var tenantIds = firstPaid.Select(x => x.TenantId).ToList();
        var sources = await db.Tenants.IgnoreQueryFilters()
            .Where(t => tenantIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, t => t.UtmSource);
        var newCustomers = firstPaid
            .GroupBy(x => (Month: x.FirstPaidAt.ToString("yyyy-MM"),
                Channel: (sources.GetValueOrDefault(x.TenantId) ?? "(none)").ToLowerInvariant()))
            .ToDictionary(g => g.Key, g => g.Count());
        var cac = spend
            .Where(s => string.CompareOrdinal(s.Month, start.ToString("yyyy-MM")) >= 0
                        && string.CompareOrdinal(s.Month, end.AddDays(-1).ToString("yyyy-MM")) <= 0)
            .Select(s =>
            {
                var customers = newCustomers.GetValueOrDefault((s.Month, s.Channel));
                return new { s.Month, s.Channel, spend = s.AmountEur, customers, cac = customers > 0 ? Math.Round(s.AmountEur / customers, 2) : (decimal?)null };
            })
            .OrderBy(x => x.Month).ThenBy(x => x.Channel).ToList();

        var eventsCreated = Step(FunnelSteps.EventCreated);
        return Ok(new
        {
            from = start,
            to = end,
            funnel = new
            {
                signedUp = Step(FunnelSteps.SignedUp),
                eventsCreated,
                invitationsCompleted = Step(FunnelSteps.InvitationCompleted),
                published = Step(FunnelSteps.Published),
                firstRsvp = Step(FunnelSteps.FirstRsvp),
                purchased = Step(FunnelSteps.Purchased)
            },
            revenue = new
            {
                total = paid.Sum(o => o.Amount),
                paidOrders = paid.Count,
                paidEvents,
                byPackage,
                averageOrderValueWithExtras = paidEvents > 0 ? Math.Round(perEvent.Average(x => x.All), 2) : (decimal?)null,
                averageOrderValueWithoutExtras = paidEvents > 0 ? Math.Round(perEvent.Average(x => x.Packages), 2) : (decimal?)null,
                conversionToPaid = eventsCreated > 0 ? Math.Round((decimal)paidEvents / eventsCreated, 3) : (decimal?)null
            },
            refunds = new { count = refunds.Count, amount = refunds.Sum() },
            support = new
            {
                minutes = supportMinutes,
                minutesPerPaidEvent = paidEvents > 0 ? Math.Round((decimal)supportMinutes / paidEvents, 1) : (decimal?)null
            },
            partnerSales = (object?)null,
            cac
        });
    }
}
