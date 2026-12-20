using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Common;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests.Sql;

/// <summary>Package limits, gated features, event lifecycle and funnel steps through the API (backlog §4).</summary>
public class EntitlementAndLifecycleTests(SqlServerApiFactory factory) : IClassFixture<SqlServerApiFactory>
{
    private async Task<(HttpClient Client, Guid EventId)> NewOwnerWithEventAsync(string marker, DateTime? date = null)
    {
        var data = await SqlTestData.CreateTenantAsync(factory.Services, marker);
        var client = await SqlTestData.SignInAsync(factory, data.Email);
        var create = await client.PostAsJsonAsync("/api/v1/events",
            new { title = $"{marker} event", eventType = "Wedding", eventDate = date ?? DateTime.UtcNow.Date.AddMonths(6) });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var id = (await create.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        return (client, id);
    }

    private async Task SetPackageAsync(Guid eventId, Guid packageId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var sub = await db.Subscriptions.IgnoreQueryFilters().SingleAsync(s => s.EventId == eventId && s.Status == SubscriptionStatus.Active);
        sub.PackageId = packageId;
        await db.SaveChangesAsync();
    }

    private static Task<HttpResponseMessage> AddGuest(HttpClient c, Guid eventId, int plusOnes = 0) =>
        c.PostAsJsonAsync($"/api/v1/events/{eventId}/guests", new { firstName = "G", lastName = "X", allowedPlusOnes = plusOnes });

    [SqlFact]
    public async Task NewEvent_IsOnFree_AndCountsPeopleNotGuests()
    {
        var (client, eventId) = await NewOwnerWithEventAsync("FREELIMIT");

        // 9 guests with 2 companions each = 27 people, then one with 2 more = 30 (the Free limit).
        for (var i = 0; i < 9; i++) Assert.Equal(HttpStatusCode.Created, (await AddGuest(client, eventId, 2)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await AddGuest(client, eventId, 2)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await AddGuest(client, eventId)).StatusCode);
    }

    [SqlFact]
    public async Task GatedFeatures_FollowThePackage()
    {
        var (client, eventId) = await NewOwnerWithEventAsync("GATES");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/v1/events/{eventId}/guests/export.xlsx")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/v1/events/{eventId}/tables")).StatusCode);

        await SetPackageAsync(eventId, PackageCatalog.GoldId);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/v1/events/{eventId}/guests/export.xlsx")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/v1/events/{eventId}/tables")).StatusCode);

        var features = await client.GetFromJsonAsync<JsonElement>($"/api/v1/subscriptions/event/{eventId}/features");
        Assert.Equal(300, features.GetProperty("features").GetProperty("max_guests").GetProperty("integerValue").GetInt32());
    }

    [SqlFact]
    public async Task EventDate_MoreThan12MonthsAhead_IsRefused()
    {
        var data = await SqlTestData.CreateTenantAsync(factory.Services, "FARDATE");
        var client = await SqlTestData.SignInAsync(factory, data.Email);
        var response = await client.PostAsJsonAsync("/api/v1/events",
            new { title = "Far", eventType = "Wedding", eventDate = DateTime.UtcNow.AddMonths(13) });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [SqlFact]
    public async Task DateChanges_TwoAllowed_ThirdNeedsSupport_AndPaidExpiryFollows()
    {
        var start = DateTime.UtcNow.Date.AddMonths(4);
        var (client, eventId) = await NewOwnerWithEventAsync("DATES", start);
        await SetPackageAsync(eventId, PackageCatalog.SilverId);

        object Update(DateTime d) => new { title = "DATES event", eventType = "Wedding", eventDate = d };
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/v1/events/{eventId}", Update(start.AddDays(7)))).StatusCode);
        var second = start.AddDays(14);
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/v1/events/{eventId}", Update(second))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync($"/api/v1/events/{eventId}", Update(start.AddDays(21)))).StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var evt = await db.Events.IgnoreQueryFilters().SingleAsync(e => e.Id == eventId);
        Assert.Equal(2, evt.DateChangeCount);
        Assert.Equal(second.AddMonths(3), evt.ExpiresAt);
        Assert.Equal(2, await db.AuditLogs.CountAsync(a => a.Action == "event.date_changed" && a.EventId == eventId));
    }

    [SqlFact]
    public async Task PublishingFree_Starts30Days_AndRecordsFunnelSteps()
    {
        var (client, eventId) = await NewOwnerWithEventAsync("PUBLISH");
        var publish = await client.PatchAsJsonAsync($"/api/v1/events/{eventId}/status", new { status = "Published" });
        Assert.Equal(HttpStatusCode.OK, publish.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var evt = await db.Events.IgnoreQueryFilters().SingleAsync(e => e.Id == eventId);
        Assert.Equal(evt.PublishedAt!.Value.AddDays(30), evt.ExpiresAt);

        var steps = await db.FunnelEvents.Where(f => f.EventId == eventId).Select(f => f.Name).ToListAsync();
        Assert.Contains(FunnelSteps.EventCreated, steps);
        Assert.Contains(FunnelSteps.Published, steps);
    }

    [SqlFact]
    public async Task SignUp_StoresFirstTouchUtm_AndSignedUpStep()
    {
        var client = factory.CreateClient();
        var email = $"utm-{Guid.NewGuid():N}@example.com";
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email, password = SqlTestData.Password, firstName = "U", lastName = "T", acceptTerms = true,
            utmSource = "instagram", utmMedium = "social", utmCampaign = "launch"
        });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var tenantId = await db.UserTenants.IgnoreQueryFilters()
            .Where(ut => ut.UserId == db.Users.Single(u => u.Email == email).Id).Select(ut => ut.TenantId).SingleAsync();
        var tenant = await db.Tenants.IgnoreQueryFilters().SingleAsync(t => t.Id == tenantId);
        Assert.Equal(("instagram", "social", "launch"), (tenant.UtmSource, tenant.UtmMedium, tenant.UtmCampaign));
        Assert.True(await db.FunnelEvents.AnyAsync(f => f.TenantId == tenantId && f.Name == FunnelSteps.SignedUp));
    }

    [SqlFact]
    public async Task EditingAfterPublish_KeepsEverySection_InOneDraft()
    {
        var data = await SqlTestData.CreateTenantAsync(factory.Services, "REEDIT");
        var client = await SqlTestData.SignInAsync(factory, data.Email);
        var welcomeId = Guid.NewGuid();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var hero = await db.InvitationSections.IgnoreQueryFilters().SingleAsync(s => s.Id == data.SectionId);
            db.InvitationSections.Add(new Domain.Entities.InvitationSection
            {
                Id = welcomeId, TenantId = data.TenantId, InvitationVersionId = hero.InvitationVersionId,
                SectionType = "welcome_text", SortOrder = 1, ConfigurationJson = "{}"
            });
            await db.SaveChangesAsync();
        }

        var invitation = $"/api/v1/events/{data.EventId}/invitation";
        async Task SaveBoth(string text)
        {
            // Like the editor: several saves in a row, always with the ids it loaded at first.
            foreach (var (id, field) in new[] { (data.SectionId, "title"), (welcomeId, "text") })
            {
                var r = await client.PutAsJsonAsync($"{invitation}/sections/{id}",
                    new { configurationJson = $"{{\"{field}\":\"{field}-{text}\"}}" });
                Assert.True(r.IsSuccessStatusCode, await r.Content.ReadAsStringAsync());
            }
        }
        async Task<string> PublishAndRead()
        {
            var r = await client.PostAsync($"{invitation}/publish", null);
            Assert.Equal(HttpStatusCode.OK, r.StatusCode);
            var slug = (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("slug").GetString();
            return await factory.CreateClient().GetStringAsync($"/api/v1/invitations/by-slug/{slug}");
        }

        foreach (var round in new[] { "one", "two", "three" })
        {
            await SaveBoth(round);
            var page = await PublishAndRead();
            Assert.Contains($"title-{round}", page);
            Assert.Contains($"text-{round}", page);
        }

        using var check = factory.Services.CreateScope();
        Assert.Equal(3, await check.ServiceProvider.GetRequiredService<ApplicationDbContext>()
            .InvitationVersions.IgnoreQueryFilters().CountAsync(v => v.EventId == data.EventId));
    }
}
