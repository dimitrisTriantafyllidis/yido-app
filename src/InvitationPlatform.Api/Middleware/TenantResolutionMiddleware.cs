using System.Security.Claims;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Infrastructure.Identity;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Middleware;

public class TenantResolutionMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(
        HttpContext context, ITenantContext tenantContext, ApplicationDbContext db, IConfiguration configuration)
    {
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var tc = (TenantContext)tenantContext;
            var userIdClaim = context.User.FindFirstValue(ClaimTypes.NameIdentifier);

            if (Guid.TryParse(userIdClaim, out var userId))
            {
                tc.UserId = userId;
                tc.IsAuthenticated = true;

                // Admins must have passed 2FA in this session (backlog §2.9). Without it they act
                // as a normal user: no admin endpoints and no tenant filter bypass.
                var hasAdminRole = context.User.IsInRole("Admin");
                var requireMfa = configuration.GetValue("Security:RequireAdminMfa", true);
                var isAdmin = hasAdminRole && (!requireMfa || MfaClaims.HasMfa(context.User));
                tc.IsSystemAdmin = isAdmin;
                tc.AdminMfaRequired = hasAdminRole && !isAdmin;

                var impersonated = context.User.FindFirstValue(ImpersonationClaims.TenantId);
                var startedAt = ImpersonationClaims.StartedAtOf(context.User);
                var expiresAt = startedAt + ImpersonationClaims.MaxDuration;
                if (isAdmin && Guid.TryParse(impersonated, out var impersonatedTenantId)
                    && expiresAt is not null && expiresAt > DateTime.UtcNow)
                {
                    // Act exactly as the customer: their tenant, no admin bypass of the tenant filter.
                    tc.TenantId = impersonatedTenantId;
                    tc.IsSystemAdmin = false;
                    tc.IsImpersonating = true;
                    tc.ImpersonationExpiresAt = expiresAt;
                }
                else
                {
                    var userTenant = await db.Set<Domain.Entities.UserTenant>()
                        .Where(ut => ut.UserId == userId)
                        .OrderByDescending(ut => ut.IsOwner)
                        .ThenBy(ut => ut.JoinedAt)
                        .FirstOrDefaultAsync();

                    if (userTenant != null)
                        tc.TenantId = userTenant.TenantId;
                }
            }
        }

        await next(context);

        // Every change made while impersonating is recorded under the real admin (backlog §3).
        if (tenantContext.IsImpersonating && !HttpMethods.IsGet(context.Request.Method)
            && !HttpMethods.IsHead(context.Request.Method) && !HttpMethods.IsOptions(context.Request.Method))
        {
            var audit = context.RequestServices.GetRequiredService<IAuditService>();
            await audit.LogAsync(
                "impersonation.request",
                actorUserId: tenantContext.UserId,
                tenantId: tenantContext.TenantId,
                details: $"{context.Request.Method} {context.Request.Path} -> {context.Response.StatusCode}",
                ipAddress: context.Connection.RemoteIpAddress?.ToString());
        }
    }
}
