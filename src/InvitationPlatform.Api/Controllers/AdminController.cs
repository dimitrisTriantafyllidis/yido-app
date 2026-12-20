using InvitationPlatform.Infrastructure.Identity;
using System.Security.Claims;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Payments;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Controllers;

[ApiController]
[Route("api/v1/admin")]
[Authorize]
public class AdminController(
    ApplicationDbContext db,
    ITenantContext tenantContext,
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    IStripeCheckoutService stripe,
    IAuditService audit,
    IFileStorageService fileStorage,
    OrderService orders) : ControllerBase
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

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        if (AdminGuard() is { } f) return f;

        var totalCustomers = await db.Tenants.CountAsync();
        var activeCustomers = await db.Tenants.CountAsync(t => t.Status == TenantStatus.Active);
        var totalEvents = await db.Events.CountAsync();
        var publishedEvents = await db.Events.CountAsync(e => e.Status == EventStatus.Published);
        var totalRsvps = await db.Rsvps.CountAsync();
        var activeSubscriptions = await db.Subscriptions.CountAsync(s => s.Status == SubscriptionStatus.Active);
        var totalRevenue = await db.Orders
            .Where(o => o.Status == OrderStatus.Paid)
            .SumAsync(o => (decimal?)o.Amount) ?? 0;

        var recentEvents = await db.Events
            .OrderByDescending(e => e.CreatedAt)
            .Take(5)
            .Select(e => new
            {
                e.Id,
                e.Title,
                EventType = e.EventType.ToString(),
                Status = e.Status.ToString(),
                e.CreatedAt,
                TenantName = e.Tenant.Name
            })
            .ToListAsync();

        var recentOrders = await db.Orders
            .OrderByDescending(o => o.CreatedAt)
            .Take(5)
            .Select(o => new
            {
                o.Id,
                o.Amount,
                o.Currency,
                Status = o.Status.ToString(),
                o.CreatedAt,
                TenantName = o.Tenant.Name,
                PackageName = o.Subscription != null ? o.Subscription.Package.DisplayName : null
            })
            .ToListAsync();

        return Ok(new
        {
            totalCustomers,
            activeCustomers,
            totalEvents,
            publishedEvents,
            totalRsvps,
            activeSubscriptions,
            totalRevenue,
            recentEvents,
            recentOrders
        });
    }

    [HttpGet("customers")]
    public async Task<IActionResult> GetCustomers(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (AdminGuard() is { } f) return f;

        var query = db.Tenants.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            query = query.Where(t => t.Name.Contains(search) || t.Slug.Contains(search));

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<TenantStatus>(status, out var s))
            query = query.Where(t => t.Status == s);

        var total = await query.CountAsync();

        var items = await query
            .OrderByDescending(t => t.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new
            {
                t.Id,
                t.Name,
                t.Slug,
                Status = t.Status.ToString(),
                t.Locale,
                t.CreatedAt,
                EventCount = t.Events.Count(e => !e.IsDeleted)
            })
            .ToListAsync();

        return Ok(new { items, total, page, pageSize });
    }

    [HttpGet("customers/{tenantId:guid}")]
    public async Task<IActionResult> GetCustomerDetail(Guid tenantId)
    {
        if (AdminGuard() is { } f) return f;

        var tenant = await db.Tenants
            .Where(t => t.Id == tenantId)
            .Select(t => new
            {
                t.Id,
                t.Name,
                t.Slug,
                Status = t.Status.ToString(),
                t.Locale,
                t.CreatedAt,
                Events = t.Events.Where(e => !e.IsDeleted).Select(e => new
                {
                    e.Id,
                    e.Title,
                    EventType = e.EventType.ToString(),
                    Status = e.Status.ToString(),
                    e.EventDate,
                    e.CreatedAt
                })
            })
            .FirstOrDefaultAsync();

        if (tenant is null) return NotFound();

        var userIds = await db.UserTenants
            .Where(ut => ut.TenantId == tenantId)
            .Select(ut => ut.UserId)
            .ToListAsync();

        var users = await db.Users
            .Where(u => userIds.Contains(u.Id))
            .Select(u => new
            {
                u.Id,
                u.Email,
                u.FirstName,
                u.LastName,
                u.CreatedAt,
                IsOwner = db.UserTenants.Any(ut => ut.UserId == u.Id && ut.TenantId == tenantId && ut.IsOwner)
            })
            .ToListAsync();

        var subscriptions = await db.Subscriptions
            .Where(s => s.TenantId == tenantId)
            .Include(s => s.Package)
            .OrderByDescending(s => s.CreatedAt)
            .Select(s => new
            {
                s.Id,
                s.EventId,
                PackageName = s.Package.DisplayName,
                PackageTier = s.Package.Tier.ToString(),
                Status = s.Status.ToString(),
                s.PaidAmount,
                s.ActivatedAt,
                s.ExpiresAt
            })
            .ToListAsync();

        var overrides = await db.TenantFeatureOverrides
            .Where(o => o.TenantId == tenantId)
            .OrderByDescending(o => o.CreatedAt)
            .Select(o => new
            {
                o.Id,
                o.EventId,
                o.FeatureKey,
                o.BooleanValue,
                o.IntegerValue,
                o.StringValue,
                o.Reason,
                o.CreatedAt
            })
            .ToListAsync();

        return Ok(new
        {
            tenant.Id,
            tenant.Name,
            tenant.Slug,
            tenant.Status,
            tenant.Locale,
            tenant.CreatedAt,
            tenant.Events,
            users,
            subscriptions,
            featureOverrides = overrides
        });
    }

    [HttpPost("customers/{tenantId:guid}/feature-overrides")]
    public async Task<IActionResult> CreateFeatureOverride(Guid tenantId, [FromBody] FeatureOverrideRequest request)
    {
        if (AdminGuard() is { } f) return f;

        if (!await db.Tenants.AnyAsync(t => t.Id == tenantId))
            return NotFound();

        if (string.IsNullOrWhiteSpace(request.FeatureKey))
            return BadRequest(new ProblemDetails { Title = "FeatureKey is required." });

        var entity = new TenantFeatureOverride
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            EventId = request.EventId,
            FeatureKey = request.FeatureKey.Trim(),
            BooleanValue = request.BooleanValue,
            IntegerValue = request.IntegerValue,
            StringValue = request.StringValue,
            Reason = request.Reason,
            GrantedByUserId = tenantContext.UserId
        };
        db.TenantFeatureOverrides.Add(entity);
        await db.SaveChangesAsync();

        await audit.LogAsync(
            "admin.feature_override",
            actorUserId: tenantContext.UserId,
            tenantId: tenantId,
            eventId: request.EventId,
            entityType: "TenantFeatureOverride",
            entityId: entity.Id.ToString(),
            details: request.FeatureKey,
            ipAddress: HttpContext.Connection.RemoteIpAddress?.ToString());

        return Ok(new
        {
            entity.Id,
            entity.FeatureKey,
            entity.BooleanValue,
            entity.IntegerValue,
            entity.StringValue,
            entity.EventId
        });
    }

    public record ImpersonateRequest(string? Reason);

    /// <summary>
    /// Start "editing as" a customer (backlog §3): a reason is required, the session lasts at most
    /// 60 minutes, and while it lasts the admin acts exactly as the customer. Every change is audited
    /// under the admin's own name. stop=true ends it (allowed while impersonating).
    /// </summary>
    [HttpPost("impersonate/{tenantId:guid}")]
    public async Task<IActionResult> Impersonate(
        Guid tenantId,
        [FromQuery] bool stop = false,
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] ImpersonateRequest? request = null)
    {
        // While impersonating the admin is not IsSystemAdmin, but must still be able to stop.
        if (!(stop && tenantContext.IsImpersonating) && AdminGuard() is { } f) return f;

        var userId = tenantContext.UserId;
        if (userId is null) return Unauthorized();

        var user = await userManager.FindByIdAsync(userId.Value.ToString());
        if (user is null) return Unauthorized();

        if (stop)
        {
            // Keep the 2FA mark, or the admin would lose admin rights by ending impersonation.
            await signInManager.SignInWithClaimsAsync(user, isPersistent: false, [MfaClaims.Claim()]);
            await audit.LogAsync("admin.impersonate_stop", actorUserId: userId, tenantId: tenantId,
                ipAddress: HttpContext.Connection.RemoteIpAddress?.ToString());
            return Ok(new { impersonating = false });
        }

        var reason = request?.Reason?.Trim() ?? "";
        if (reason.Length < 10)
            return BadRequest(new ProblemDetails { Title = "Write the reason for impersonating (at least 10 characters), e.g. the support ticket." });
        reason = reason[..Math.Min(reason.Length, 300)];

        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == tenantId);
        if (tenant is null) return NotFound();

        var startedAt = DateTime.UtcNow;
        var principal = await signInManager.CreateUserPrincipalAsync(user);
        if (principal.Identity is ClaimsIdentity identity)
        {
            identity.AddClaim(new Claim(ImpersonationClaims.TenantId, tenantId.ToString()));
            identity.AddClaim(new Claim(ImpersonationClaims.StartedAt, startedAt.ToString("O")));
            identity.AddClaim(new Claim(ImpersonationClaims.Reason, reason));
            if (MfaClaims.HasMfa(User)) identity.AddClaim(MfaClaims.Claim());
        }

        await HttpContext.SignInAsync(
            IdentityConstants.ApplicationScheme,
            principal,
            new AuthenticationProperties { IsPersistent = false });

        await audit.LogAsync(
            "admin.impersonate_start",
            actorUserId: userId,
            tenantId: tenantId,
            details: $"tenant={tenant.Name}; reason={reason}",
            ipAddress: HttpContext.Connection.RemoteIpAddress?.ToString());

        return Ok(new
        {
            impersonating = true,
            tenantId,
            tenantName = tenant.Name,
            expiresAt = startedAt + ImpersonationClaims.MaxDuration
        });
    }

    [HttpPut("customers/{tenantId:guid}/status")]
    public async Task<IActionResult> UpdateCustomerStatus(Guid tenantId, [FromBody] UpdateStatusRequest request)
    {
        if (AdminGuard() is { } f) return f;

        var tenant = await db.Tenants.FindAsync(tenantId);
        if (tenant is null) return NotFound();

        if (!Enum.TryParse<TenantStatus>(request.Status, out var newStatus))
            return BadRequest(new { message = "Invalid status" });

        tenant.Status = newStatus;
        await db.SaveChangesAsync();

        return Ok(new { status = tenant.Status.ToString() });
    }

    private IQueryable<AuditLog> FilterAuditLogs(
        string? action, Guid? tenantId, Guid? eventId, string? user, DateTime? from, DateTime? to)
    {
        var query = db.AuditLogs.AsQueryable();
        if (!string.IsNullOrWhiteSpace(action))
            query = query.Where(a => a.Action.Contains(action));
        if (tenantId.HasValue)
            query = query.Where(a => a.TenantId == tenantId);
        if (eventId.HasValue)
            query = query.Where(a => a.EventId == eventId);
        if (!string.IsNullOrWhiteSpace(user))
        {
            var ids = db.Users.Where(u => u.Email!.Contains(user)).Select(u => (Guid?)u.Id);
            query = query.Where(a => ids.Contains(a.ActorUserId));
        }
        if (from.HasValue)
        {
            var start = AdminDates.AsUtc(from.Value).Date;
            query = query.Where(a => a.CreatedAt >= start);
        }
        if (to.HasValue)
        {
            var end = AdminDates.AsUtc(to.Value).Date.AddDays(1);
            query = query.Where(a => a.CreatedAt < end);
        }
        return query;
    }

    private async Task<List<AuditLogRow>> ToRowsAsync(List<AuditLog> logs)
    {
        var userIds = logs.Where(l => l.ActorUserId != null).Select(l => l.ActorUserId!.Value).Distinct().ToList();
        var tenantIds = logs.Where(l => l.TenantId != null).Select(l => l.TenantId!.Value).Distinct().ToList();
        var emails = await db.Users.Where(u => userIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.Email);
        var tenants = await db.Tenants.IgnoreQueryFilters().Where(t => tenantIds.Contains(t.Id)).ToDictionaryAsync(t => t.Id, t => t.Name);
        return logs.Select(a => new AuditLogRow(
            a.Id, a.Action, a.ActorUserId,
            a.ActorUserId is Guid uid && emails.TryGetValue(uid, out var em) ? em : null,
            a.TenantId,
            a.TenantId is Guid tid && tenants.TryGetValue(tid, out var tn) ? tn : null,
            a.EventId, a.EntityType, a.EntityId, a.Details, a.IpAddress, a.CreatedAt)).ToList();
    }

    public record AuditLogRow(
        Guid Id, string Action, Guid? ActorUserId, string? ActorEmail, Guid? TenantId, string? TenantName,
        Guid? EventId, string? EntityType, string? EntityId, string? Details, string? IpAddress, DateTime CreatedAt);

    /// <summary>Audit log viewer (backlog §3): by action, tenant, event, actor email and date range.</summary>
    [HttpGet("audit-logs")]
    public async Task<IActionResult> SearchAuditLogs(
        [FromQuery] string? action,
        [FromQuery] Guid? tenantId,
        [FromQuery] Guid? eventId,
        [FromQuery] string? user,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50)
    {
        if (AdminGuard() is { } f) return f;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var query = FilterAuditLogs(action, tenantId, eventId, user, from, to);
        var total = await query.CountAsync();
        var logs = await query
            .OrderByDescending(a => a.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return Ok(new { items = await ToRowsAsync(logs), total, page, pageSize });
    }

    /// <summary>The same search as CSV (max 10,000 rows). The export itself is audited.</summary>
    [HttpGet("audit-logs/export.csv")]
    public async Task<IActionResult> ExportAuditLogs(
        [FromQuery] string? action, [FromQuery] Guid? tenantId, [FromQuery] Guid? eventId,
        [FromQuery] string? user, [FromQuery] DateTime? from, [FromQuery] DateTime? to)
    {
        if (AdminGuard() is { } f) return f;

        var logs = await FilterAuditLogs(action, tenantId, eventId, user, from, to)
            .OrderByDescending(a => a.CreatedAt).Take(10_000).ToListAsync();
        var rows = await ToRowsAsync(logs);

        var csv = new System.Text.StringBuilder("CreatedAt,Action,Actor,Tenant,EventId,EntityType,EntityId,Details,IpAddress\n");
        foreach (var r in rows)
        {
            csv.AppendJoin(',', new[]
            {
                r.CreatedAt.ToString("O"), r.Action, r.ActorEmail, r.TenantName, r.EventId?.ToString(),
                r.EntityType, r.EntityId, r.Details, r.IpAddress
            }.Select(CsvCell)).Append('\n');
        }

        await audit.LogAsync("admin.audit_export", actorUserId: tenantContext.UserId,
            details: $"rows={rows.Count}; action={action}; user={user}; from={from:yyyy-MM-dd}; to={to:yyyy-MM-dd}",
            ipAddress: HttpContext.Connection.RemoteIpAddress?.ToString());

        var bytes = System.Text.Encoding.UTF8.GetPreamble().Concat(System.Text.Encoding.UTF8.GetBytes(csv.ToString())).ToArray();
        return File(bytes, "text/csv; charset=utf-8", $"audit-{DateTime.UtcNow:yyyyMMdd-HHmm}.csv");
    }

    /// <summary>Quotes a CSV cell and neutralises spreadsheet formulas.</summary>
    internal static string CsvCell(string? value)
    {
        if (string.IsNullOrEmpty(value)) return "";
        if (value[0] is '=' or '+' or '-' or '@') value = "'" + value;
        return $"\"{value.Replace("\"", "\"\"")}\"";
    }

    [HttpPost("audit-logs")]
    public async Task<IActionResult> CreateAuditLog([FromBody] CreateAuditLogRequest request)
    {
        if (AdminGuard() is { } f) return f;

        await audit.LogAsync(
            request.Action,
            actorUserId: tenantContext.UserId,
            tenantId: request.TenantId,
            eventId: request.EventId,
            entityType: request.EntityType,
            entityId: request.EntityId,
            details: request.Details,
            ipAddress: HttpContext.Connection.RemoteIpAddress?.ToString());

        return Ok(new { message = "Logged" });
    }

    /// <summary>
    /// Moderation queue (backlog §3): flagged images, plus guest uploads nobody has reviewed yet.
    /// Owner uploads are not queued unless someone flags them.
    /// </summary>
    [HttpGet("media/moderation")]
    public async Task<IActionResult> GetModerationQueue([FromQuery] int page = 1, [FromQuery] int pageSize = 24)
    {
        if (AdminGuard() is { } f) return f;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.MediaFiles.Where(m => m.IsFlagged || (m.IsGuestUpload && !m.IsModerated));
        var total = await query.CountAsync();
        var rows = await query
            .OrderByDescending(m => m.IsFlagged)
            .ThenByDescending(m => m.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new
            {
                m.Id,
                m.TenantId,
                TenantName = m.Tenant.Name,
                m.EventId,
                EventTitle = m.Event.Title,
                m.OriginalFileName,
                m.StoredFileName,
                m.ThumbnailFileName,
                MediaType = m.MediaType.ToString(),
                m.IsFlagged,
                m.IsModerated,
                m.IsGuestUpload,
                m.GuestDisplayName,
                m.CreatedAt
            })
            .ToListAsync();

        var items = rows.Select(m => new
        {
            m.Id, m.TenantId, m.TenantName, m.EventId, m.EventTitle, m.OriginalFileName, m.MediaType,
            m.IsFlagged, m.IsModerated, m.IsGuestUpload, m.GuestDisplayName, m.CreatedAt,
            Url = fileStorage.GetFileUrl(m.StoredFileName),
            ThumbnailUrl = m.ThumbnailFileName is null ? null : fileStorage.GetFileUrl(m.ThumbnailFileName)
        });

        return Ok(new { items, total, page, pageSize });
    }

    [HttpPost("media/{id:guid}/flag")]
    public async Task<IActionResult> FlagMedia(Guid id)
    {
        if (AdminGuard() is { } f) return f;

        var media = await db.MediaFiles.FindAsync(id);
        if (media is null) return NotFound();

        media.IsFlagged = true;
        await db.SaveChangesAsync();
        await audit.LogAsync("admin.media_flag", actorUserId: tenantContext.UserId,
            tenantId: media.TenantId, eventId: media.EventId,
            entityType: "MediaFile", entityId: id.ToString());
        return Ok(new { media.Id, media.IsFlagged });
    }

    [HttpPost("media/{id:guid}/moderate")]
    public async Task<IActionResult> ModerateMedia(Guid id, [FromBody] ModerateMediaRequest request)
    {
        if (AdminGuard() is { } f) return f;

        var media = await db.MediaFiles.FindAsync(id);
        if (media is null) return NotFound();

        media.IsModerated = true;
        media.IsFlagged = request.KeepFlagged;
        await db.SaveChangesAsync();
        await audit.LogAsync("admin.media_moderate", actorUserId: tenantContext.UserId,
            tenantId: media.TenantId, eventId: media.EventId,
            entityType: "MediaFile", entityId: id.ToString(),
            details: request.KeepFlagged ? "flagged" : "cleared");
        return Ok(new { media.Id, media.IsModerated, media.IsFlagged });
    }

    [HttpGet("events")]
    public async Task<IActionResult> GetEvents(
        [FromQuery] string? search,
        [FromQuery] string? status,
        [FromQuery] string? eventType,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (AdminGuard() is { } f) return f;

        var query = db.Events.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
            query = query.Where(e => e.Title.Contains(search) || (e.Slug != null && e.Slug.Contains(search)));

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<EventStatus>(status, out var s))
            query = query.Where(e => e.Status == s);

        if (!string.IsNullOrWhiteSpace(eventType) && Enum.TryParse<EventType>(eventType, out var et))
            query = query.Where(e => e.EventType == et);

        var total = await query.CountAsync();

        var items = await query
            .OrderByDescending(e => e.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(e => new
            {
                e.Id,
                e.Title,
                EventType = e.EventType.ToString(),
                Status = e.Status.ToString(),
                e.Slug,
                e.EventDate,
                e.CreatedAt,
                TenantName = e.Tenant.Name,
                e.TenantId,
                GuestCount = e.Guests.Count(g => !g.IsDeleted),
                RsvpCount = e.Rsvps.Count
            })
            .ToListAsync();

        return Ok(new { items, total, page, pageSize });
    }

    [HttpPost("events/{eventId:guid}/unpublish")]
    public async Task<IActionResult> UnpublishEvent(Guid eventId)
    {
        if (AdminGuard() is { } f) return f;

        var ev = await db.Events.FindAsync(eventId);
        if (ev is null) return NotFound();

        ev.Status = EventStatus.Draft;
        ev.PublishedAt = null;
        await db.SaveChangesAsync();

        return Ok(new { status = "Draft" });
    }

    [HttpGet("orders")]
    public async Task<IActionResult> GetOrders(
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (AdminGuard() is { } f) return f;

        var query = db.Orders.AsQueryable();

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<OrderStatus>(status, out var s))
            query = query.Where(o => o.Status == s);

        var total = await query.CountAsync();

        var items = await query
            .OrderByDescending(o => o.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(o => new
            {
                o.Id,
                o.Amount,
                o.Currency,
                Status = o.Status.ToString(),
                OrderType = o.OrderType.ToString(),
                o.PaidAt,
                o.CreatedAt,
                TenantName = o.Tenant.Name,
                o.TenantId,
                SubscriptionId = o.SubscriptionId,
                o.NetAmount,
                o.VatAmount,
                o.BillingName,
                o.WantsInvoice,
                o.CompanyName,
                o.VatNumber,
                o.TaxOffice,
                o.BillingAddress
            })
            .ToListAsync();

        return Ok(new { items, total, page, pageSize });
    }

    [HttpPost("orders/{orderId:guid}/refund")]
    public async Task<IActionResult> RefundOrder(Guid orderId)
    {
        if (AdminGuard() is { } f) return f;

        var order = await db.Orders.FindAsync(orderId);
        if (order is null) return NotFound();

        if (await orders.WhyNotRefundableAsync(order) is { } reason)
            return Conflict(new ProblemDetails { Title = reason, Status = StatusCodes.Status409Conflict });

        if (!string.IsNullOrWhiteSpace(order.StripePaymentIntentId) && stripe.IsConfigured)
            await stripe.RefundAsync(order.StripePaymentIntentId);

        // Takes the package or add-on back as well as marking the order.
        await orders.MarkRefundedAsync(order);

        await audit.LogAsync("admin.order_refund", actorUserId: tenantContext.UserId,
            tenantId: order.TenantId, eventId: order.EventId, entityType: "Order", entityId: orderId.ToString(),
            details: $"amount={order.Amount:0.00}");

        return Ok(new { status = "Refunded" });
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers(
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        if (AdminGuard() is { } f) return f;

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Users.AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u =>
                (u.Email != null && u.Email.Contains(term)) ||
                u.FirstName.Contains(term) ||
                u.LastName.Contains(term));
        }

        var total = await query.CountAsync();

        var pageUsers = await query
            .OrderByDescending(u => u.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new
            {
                u.Id,
                u.Email,
                u.FirstName,
                u.LastName,
                u.IsSystemAdmin,
                u.IsDeleted,
                u.LockoutEnd,
                u.CreatedAt,
                TenantCount = db.UserTenants.Count(ut => ut.UserId == u.Id)
            })
            .ToListAsync();

        var userIds = pageUsers.Select(u => u.Id).ToList();
        var rolesByUser = await db.UserRoles
            .Where(ur => userIds.Contains(ur.UserId))
            .Join(db.Roles, ur => ur.RoleId, r => r.Id, (ur, r) => new { ur.UserId, RoleName = r.Name! })
            .ToListAsync();

        var items = pageUsers.Select(u => new
        {
            u.Id,
            u.Email,
            u.FirstName,
            u.LastName,
            u.IsSystemAdmin,
            u.IsDeleted,
            LockoutEnd = u.LockoutEnd,
            u.CreatedAt,
            u.TenantCount,
            Roles = rolesByUser.Where(r => r.UserId == u.Id).Select(r => r.RoleName).ToList()
        });

        return Ok(new { items, total, page, pageSize });
    }

    [HttpGet("users/{userId:guid}")]
    public async Task<IActionResult> GetUserDetail(Guid userId)
    {
        if (AdminGuard() is { } f) return f;

        var user = await db.Users
            .Where(u => u.Id == userId)
            .Select(u => new
            {
                u.Id,
                u.Email,
                u.FirstName,
                u.LastName,
                u.Locale,
                u.IsSystemAdmin,
                u.IsDeleted,
                u.DeletedAt,
                u.LockoutEnd,
                u.AccessFailedCount,
                u.CreatedAt,
                u.UpdatedAt
            })
            .FirstOrDefaultAsync();

        if (user is null) return NotFound();

        var roles = await db.UserRoles
            .Where(ur => ur.UserId == userId)
            .Join(db.Roles, ur => ur.RoleId, r => r.Id, (_, r) => r.Name!)
            .ToListAsync();

        var tenants = await db.UserTenants
            .Where(ut => ut.UserId == userId)
            .Select(ut => new
            {
                ut.TenantId,
                ut.Tenant.Name,
                ut.Tenant.Slug,
                Status = ut.Tenant.Status.ToString(),
                ut.IsOwner,
                ut.JoinedAt
            })
            .ToListAsync();

        return Ok(new
        {
            user.Id,
            user.Email,
            user.FirstName,
            user.LastName,
            user.Locale,
            user.IsSystemAdmin,
            user.IsDeleted,
            user.DeletedAt,
            user.LockoutEnd,
            user.AccessFailedCount,
            user.CreatedAt,
            user.UpdatedAt,
            roles,
            tenants
        });
    }

    [HttpPut("users/{userId:guid}/status")]
    public async Task<IActionResult> UpdateUserStatus(Guid userId, [FromBody] UpdateUserStatusRequest request)
    {
        if (AdminGuard() is { } f) return f;

        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null) return NotFound();

        var action = request.Action?.Trim().ToLowerInvariant();
        switch (action)
        {
            case "softdelete":
                if (user.IsSystemAdmin)
                    return BadRequest(new ProblemDetails { Title = "Cannot soft-delete a system admin." });
                user.IsDeleted = true;
                user.DeletedAt = DateTime.UtcNow;
                user.UpdatedAt = DateTime.UtcNow;
                await userManager.UpdateAsync(user);
                break;

            case "restore":
                user.IsDeleted = false;
                user.DeletedAt = null;
                user.UpdatedAt = DateTime.UtcNow;
                await userManager.UpdateAsync(user);
                break;

            case "unlock":
                await userManager.SetLockoutEndDateAsync(user, null);
                await userManager.ResetAccessFailedCountAsync(user);
                break;

            default:
                return BadRequest(new ProblemDetails
                {
                    Title = "Invalid action. Use softDelete, restore, or unlock."
                });
        }

        return Ok(new
        {
            user.Id,
            user.IsDeleted,
            user.DeletedAt,
            LockoutEnd = user.LockoutEnd
        });
    }

    [HttpPut("templates/{templateId:guid}")]
    public async Task<IActionResult> UpdateTemplate(Guid templateId, [FromBody] UpdateTemplateRequest request)
    {
        if (AdminGuard() is { } f) return f;

        var template = await db.InvitationTemplates.FindAsync(templateId);
        if (template is null) return NotFound();

        if (request.Name is not null) template.Name = request.Name;
        if (request.Description is not null) template.Description = request.Description;
        if (request.IsActive.HasValue) template.IsActive = request.IsActive.Value;
        if (request.IsPremium.HasValue) template.IsPremium = request.IsPremium.Value;

        await db.SaveChangesAsync();
        return Ok(new { template.Id, template.Name, template.IsActive, template.IsPremium });
    }

    [HttpPut("packages/{packageId:guid}")]
    public async Task<IActionResult> UpdatePackage(Guid packageId, [FromBody] UpdatePackageRequest request)
    {
        if (AdminGuard() is { } f) return f;

        var package_ = await db.Packages.FindAsync(packageId);
        if (package_ is null) return NotFound();

        if (request.DisplayName is not null) package_.DisplayName = request.DisplayName;
        if (request.Description is not null) package_.Description = request.Description;
        if (request.PriceAmount.HasValue) package_.PriceAmount = request.PriceAmount.Value;
        if (request.IsActive.HasValue) package_.IsActive = request.IsActive.Value;

        await db.SaveChangesAsync();
        return Ok(new { package_.Id, package_.DisplayName, package_.PriceAmount, package_.IsActive });
    }

    public record UpdateStatusRequest(string Status);
    public record UpdateUserStatusRequest(string Action);
    public record UpdateTemplateRequest(string? Name, string? Description, bool? IsActive, bool? IsPremium);
    public record UpdatePackageRequest(string? DisplayName, string? Description, decimal? PriceAmount, bool? IsActive);
    public record FeatureOverrideRequest(
        string FeatureKey,
        Guid? EventId,
        bool? BooleanValue,
        int? IntegerValue,
        string? StringValue,
        string? Reason);
    public record CreateAuditLogRequest(
        string Action,
        Guid? TenantId,
        Guid? EventId,
        string? EntityType,
        string? EntityId,
        string? Details);
    public record ModerateMediaRequest(bool KeepFlagged = false);
}
