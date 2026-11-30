using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Common;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests.Sql;

/// <summary>Admin UI backends (backlog §3) on real SQL Server.</summary>
public class AdminToolsTests(SqlServerApiFactory factory) : IClassFixture<SqlServerApiFactory>
{
    /// <summary>An admin with 2FA, signed in with a code (admin rights need it).</summary>
    private async Task<HttpClient> SignInAdminAsync()
    {
        var email = $"admin-{Guid.NewGuid():N}@example.com";
        string key;
        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var admin = new ApplicationUser { UserName = email, Email = email, FirstName = "Ad", LastName = "Min", EmailConfirmed = true, IsSystemAdmin = true };
            Assert.True((await users.CreateAsync(admin, SqlTestData.Password)).Succeeded);
            await users.AddToRoleAsync(admin, "Admin");
            await users.ResetAuthenticatorKeyAsync(admin);
            key = (await users.GetAuthenticatorKeyAsync(admin))!;
            await users.SetTwoFactorEnabledAsync(admin, true);
        }
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });
        var login = await client.PostAsJsonAsync("/api/v1/auth/login",
            new { email, password = SqlTestData.Password, mfaCode = TestTotp.Code(key) });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return client;
    }

    [SqlFact]
    public async Task Impersonation_NeedsReason_ActsAsCustomer_AuditsChanges_AndStops()
    {
        var customer = await SqlTestData.CreateTenantAsync(factory.Services, "IMPCUST");
        var other = await SqlTestData.CreateTenantAsync(factory.Services, "IMPOTHER");
        var admin = await SignInAdminAsync();

        // A reason is required.
        var noReason = await admin.PostAsJsonAsync($"/api/v1/admin/impersonate/{customer.TenantId}", new { reason = "short" });
        Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);

        var start = await admin.PostAsJsonAsync($"/api/v1/admin/impersonate/{customer.TenantId}",
            new { reason = "Support ticket 1234: guest list" });
        Assert.Equal(HttpStatusCode.OK, start.StatusCode);

        // /me shows the banner data and the customer's tenant.
        var me = await admin.GetFromJsonAsync<JsonElement>("/api/v1/auth/me");
        Assert.Equal(customer.TenantId, me.GetProperty("impersonation").GetProperty("tenantId").GetGuid());
        Assert.Equal(customer.TenantId, me.GetProperty("currentTenant").GetProperty("tenantId").GetGuid());

        // Acts exactly as the customer: their data yes, other tenants no, admin endpoints no.
        Assert.Contains(customer.Marker, await admin.GetStringAsync($"/api/v1/events/{customer.EventId}/guests"));
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/v1/events/{other.EventId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.GetAsync("/api/v1/admin/kpis")).StatusCode);

        // A change is audited under the admin.
        var edit = await admin.PutAsJsonAsync($"/api/v1/events/{customer.EventId}/guests/{customer.GuestId}",
            new { firstName = "Edited", lastName = "BySupport" });
        Assert.Equal(HttpStatusCode.OK, edit.StatusCode);

        var stop = await admin.PostAsync($"/api/v1/admin/impersonate/{customer.TenantId}?stop=true", null);
        Assert.Equal(HttpStatusCode.OK, stop.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/v1/admin/kpis")).StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var logs = await db.AuditLogs.Where(a => a.TenantId == customer.TenantId).ToListAsync();
        Assert.Contains(logs, l => l.Action == "admin.impersonate_start" && l.Details!.Contains("ticket 1234"));
        Assert.Contains(logs, l => l.Action == "impersonation.request" && l.Details!.StartsWith("PUT ") && l.ActorUserId != null);
        Assert.Contains(logs, l => l.Action == "admin.impersonate_stop");

        // The audit viewer finds them by action, and the CSV export works.
        var search = await admin.GetFromJsonAsync<JsonElement>($"/api/v1/admin/audit-logs?action=impersonat&tenantId={customer.TenantId}");
        Assert.True(search.GetProperty("total").GetInt32() >= 3);
        var csv = await admin.GetAsync($"/api/v1/admin/audit-logs/export.csv?tenantId={customer.TenantId}");
        Assert.Equal(HttpStatusCode.OK, csv.StatusCode);
        Assert.Contains("impersonation.request", await csv.Content.ReadAsStringAsync());
    }

    [SqlFact]
    public async Task Kpis_CountFunnelRevenueRefunds_AndCac()
    {
        var t = await SqlTestData.CreateTenantAsync(factory.Services, "KPICUST");
        var month = DateTime.UtcNow.ToString("yyyy-MM");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var tenant = await db.Tenants.IgnoreQueryFilters().SingleAsync(x => x.Id == t.TenantId);
            tenant.UtmSource = "kpitest";
            var sub = new Subscription
            {
                Id = Guid.NewGuid(), TenantId = t.TenantId, EventId = t.EventId, PackageId = PackageCatalog.GoldId,
                Status = SubscriptionStatus.Active, PaidAmount = 119
            };
            var order = new Order
            {
                Id = Guid.NewGuid(), TenantId = t.TenantId, SubscriptionId = sub.Id, OrderType = OrderType.Package,
                Amount = 119, Status = OrderStatus.Paid, PaidAt = DateTime.UtcNow
            };
            var addOn = new Order
            {
                Id = Guid.NewGuid(), TenantId = t.TenantId, OrderType = OrderType.AddOn, Amount = 29,
                Status = OrderStatus.Paid, PaidAt = DateTime.UtcNow
            };
            db.AddRange(sub, order, addOn);
            db.FunnelEvents.AddRange(
                new FunnelEvent { Id = Guid.NewGuid(), Name = FunnelSteps.EventCreated, TenantId = t.TenantId, EventId = t.EventId },
                new FunnelEvent { Id = Guid.NewGuid(), Name = FunnelSteps.Purchased, TenantId = t.TenantId, EventId = t.EventId, Key = addOn.Id.ToString() });
            db.AdSpendEntries.Add(new AdSpendEntry { Id = Guid.NewGuid(), Month = month, Channel = "kpitest", AmountEur = 50 });
            db.SupportRequests.Add(new SupportRequest { Id = Guid.NewGuid(), Email = "x@example.com", Message = "help please", MinutesSpent = 12 });
            await db.SaveChangesAsync();
        }

        var admin = await SignInAdminAsync();
        var kpis = await admin.GetFromJsonAsync<JsonElement>("/api/v1/admin/kpis");
        var revenue = kpis.GetProperty("revenue");
        Assert.True(revenue.GetProperty("total").GetDecimal() >= 148);
        Assert.Contains(revenue.GetProperty("byPackage").EnumerateArray(), p => p.GetProperty("package").GetString() == "Gold");
        Assert.True(kpis.GetProperty("support").GetProperty("minutes").GetInt32() >= 12);

        var cac = kpis.GetProperty("cac").EnumerateArray().Single(c => c.GetProperty("channel").GetString() == "kpitest");
        Assert.Equal(1, cac.GetProperty("customers").GetInt32());
        Assert.Equal(50m, cac.GetProperty("cac").GetDecimal());
    }

    [SqlFact]
    public async Task ReportProblem_SignedIn_AttachesTenantAndOwnEventOnly()
    {
        var mine = await SqlTestData.CreateTenantAsync(factory.Services, "REPORTER");
        var other = await SqlTestData.CreateTenantAsync(factory.Services, "NOTMINE");
        var client = await SqlTestData.SignInAsync(factory, mine.Email);

        var ok = await client.PostAsJsonAsync("/api/v1/support/report",
            new { message = "The guest import shows an error", eventId = mine.EventId, pageUrl = "/dashboard/x" });
        var spoof = await client.PostAsJsonAsync("/api/v1/support/report",
            new { message = "Trying to attach someone else's event", eventId = other.EventId });
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.OK, spoof.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var reports = await db.SupportRequests.Where(r => r.TenantId == mine.TenantId).OrderBy(r => r.CreatedAt).ToListAsync();
        Assert.Equal(2, reports.Count);
        Assert.Equal(mine.EventId, reports[0].EventId);
        Assert.Equal(mine.Email, reports[0].Email);
        Assert.Null(reports[1].EventId);
    }

    [SqlFact]
    public async Task GdprRequest_GetsOneMonthDeadline_AndIsAdminOnly()
    {
        var customer = await SqlTestData.CreateTenantAsync(factory.Services, "GDPRCUST");
        var customerClient = await SqlTestData.SignInAsync(factory, customer.Email);
        Assert.Equal(HttpStatusCode.Forbidden, (await customerClient.GetAsync("/api/v1/admin/gdpr-requests")).StatusCode);

        var admin = await SignInAdminAsync();
        var created = await admin.PostAsJsonAsync("/api/v1/admin/gdpr-requests",
            new { email = customer.Email, type = "Deletion", receivedAt = new DateTime(2027, 1, 10) });
        Assert.Equal(HttpStatusCode.OK, created.StatusCode);

        var list = await admin.GetFromJsonAsync<JsonElement>("/api/v1/admin/gdpr-requests");
        var row = list.EnumerateArray().Single(r => r.GetProperty("email").GetString() == customer.Email);
        Assert.Equal(new DateTime(2027, 2, 10), row.GetProperty("dueAt").GetDateTime().Date);
        Assert.Equal("Open", row.GetProperty("status").GetString());
    }
}
