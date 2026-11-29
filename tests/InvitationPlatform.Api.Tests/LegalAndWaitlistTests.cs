using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests;

/// <summary>Terms acceptance (backlog §2.7) and the double opt-in waitlist (§2.8).</summary>
public class LegalAndWaitlistTests(ApiWebApplicationFactory factory) : IClassFixture<ApiWebApplicationFactory>
{
    private static object Registration(string email, bool acceptTerms) => new
    {
        email, password = "Test1234!", firstName = "Test", lastName = "User", organizationName = (string?)null,
        locale = "el", acceptTerms
    };

    [Fact]
    public async Task Register_WithoutAcceptingTerms_IsRefused()
    {
        await DatabaseSeeder.EnsureRolesAsync(factory.Services);
        var response = await factory.CreateClient().PostAsJsonAsync("/api/v1/auth/register",
            Registration($"n{Guid.NewGuid():N}@example.com", acceptTerms: false));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("terms_required", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Register_StoresTheAcceptedTermsVersion()
    {
        await DatabaseSeeder.EnsureRolesAsync(factory.Services);
        var email = $"y{Guid.NewGuid():N}@example.com";
        var response = await factory.CreateClient().PostAsJsonAsync("/api/v1/auth/register", Registration(email, acceptTerms: true));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var user = await db.Users.SingleAsync(u => u.Email == email);
        Assert.Equal("2026-11-29-draft", user.TermsVersion);
        Assert.NotNull(user.TermsAcceptedAt);
    }

    [Fact]
    public async Task Waitlist_DoubleOptIn_ConfirmThenUnsubscribe()
    {
        var client = factory.CreateClient();
        var email = $"w{Guid.NewGuid():N}@example.com";

        var join = await client.PostAsJsonAsync("/api/v1/waitlist",
            new { email, eventType = "Γάμος", eventMonth = "2027-06", acceptPrivacy = true, turnstileToken = (string?)null });
        Assert.Equal(HttpStatusCode.OK, join.StatusCode);

        string token;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var entry = await db.WaitlistEntries.SingleAsync(w => w.Email == email);
            Assert.Null(entry.ConfirmedAt); // not counted until the link is opened
            Assert.Equal("2027-06", entry.EventMonth);
            token = entry.Token;
        }

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/v1/waitlist/confirm", new { token })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/v1/waitlist/unsubscribe", new { token })).StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var entry = await db.WaitlistEntries.SingleAsync(w => w.Email == email);
            Assert.NotNull(entry.ConfirmedAt);
            Assert.NotNull(entry.UnsubscribedAt);
        }
    }

    [Fact]
    public async Task Waitlist_RejectsMissingConsent_BadMonth_AndUnknownToken()
    {
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/v1/waitlist",
            new { email = "a@example.com", acceptPrivacy = false })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/v1/waitlist",
            new { email = "a@example.com", eventMonth = "June", acceptPrivacy = true })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/v1/waitlist/confirm",
            new { token = "nope" })).StatusCode);
    }

    [Fact]
    public async Task WaitlistExport_IsNotForAnonymousUsers()
    {
        var response = await factory.CreateClient().GetAsync("/api/v1/waitlist/export.csv");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
