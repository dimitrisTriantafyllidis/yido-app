using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace InvitationPlatform.Infrastructure.Services;

/// <summary>
/// Records funnel steps (backlog §2.8). Each step is recorded once per tenant + event + key;
/// repeats are ignored. Tracking must never break the request it is called from.
/// </summary>
public class FunnelTracker(IServiceScopeFactory scopes, ILogger<FunnelTracker> logger)
{
    public async Task TrackAsync(string name, Guid? tenantId, Guid? eventId = null, string key = "", string? detail = null)
    {
        try
        {
            // Own scope and context, so a duplicate-key failure cannot leave the caller's context dirty.
            await using var scope = scopes.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var exists = await db.FunnelEvents.IgnoreQueryFilters().AnyAsync(f =>
                f.Name == name && f.TenantId == tenantId && f.EventId == eventId && f.Key == key);
            if (exists) return;

            db.FunnelEvents.Add(new FunnelEvent
            {
                Id = Guid.NewGuid(), Name = name, TenantId = tenantId, EventId = eventId, Key = key,
                Detail = detail is null ? null : detail[..Math.Min(detail.Length, 200)]
            });
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Another request recorded the same step first.
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not record funnel step {Step}", name);
        }
    }
}
