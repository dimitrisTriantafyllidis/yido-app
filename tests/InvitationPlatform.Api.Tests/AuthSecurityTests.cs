using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests;

/// <summary>Email verification and admin 2FA (backlog §2.9), end to end through the API.</summary>
public class AuthSecurityTests(ApiWebApplicationFactory factory) : IClassFixture<ApiWebApplicationFactory>
{
    private const string Password = "Test1234!";

    private HttpClient NewClient() =>
        factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });

    private async Task<ApplicationUser> CreateUserAsync(bool emailConfirmed, string? role = null)
    {
        await DatabaseSeeder.EnsureRolesAsync(factory.Services);
        using var scope = factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var email = $"u{Guid.NewGuid():N}@example.com";
        var user = new ApplicationUser
        {
            UserName = email, Email = email, FirstName = "Test", LastName = "User", EmailConfirmed = emailConfirmed
        };
        var result = await users.CreateAsync(user, Password);
        Assert.True(result.Succeeded, string.Join(", ", result.Errors.Select(e => e.Description)));
        if (role is not null) await users.AddToRoleAsync(user, role);
        return user;
    }

    private static Task<HttpResponseMessage> LoginAsync(HttpClient client, string email, string? mfaCode = null) =>
        client.PostAsJsonAsync("/api/v1/auth/login", new { email, password = Password, rememberMe = false, mfaCode });

    [Fact]
    public async Task UnverifiedEmail_CannotSignIn_AndGetsACode()
    {
        var user = await CreateUserAsync(emailConfirmed: false);
        var response = await LoginAsync(NewClient(), user.Email!);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("email_not_confirmed", body.GetProperty("code").GetString());
    }

    [Fact]
    public async Task WrongPassword_ForUnverifiedEmail_StillLooksLikeWrongPassword()
    {
        var user = await CreateUserAsync(emailConfirmed: false);
        var response = await NewClient().PostAsJsonAsync("/api/v1/auth/login",
            new { email = user.Email, password = "Wrong1234!", rememberMe = false });
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task ResendVerification_AnswersTheSame_ForUnknownEmail()
    {
        var response = await NewClient().PostAsJsonAsync("/api/v1/auth/resend-verification",
            new { email = "nobody@example.com" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Admin_WithoutMfa_IsLockedOutOfAdminEndpoints()
    {
        var admin = await CreateUserAsync(emailConfirmed: true, role: "Admin");
        var client = NewClient();

        var login = await LoginAsync(client, admin.Email!);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var me = await login.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(me.GetProperty("adminMfaRequired").GetBoolean());

        var adminCall = await client.GetAsync("/api/v1/admin/audit-logs");
        Assert.Equal(HttpStatusCode.Forbidden, adminCall.StatusCode);
        var problem = await adminCall.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("admin_mfa_required", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Admin_EnrolsMfa_ThenGetsAdminAccess_AndNextLoginNeedsCode()
    {
        var admin = await CreateUserAsync(emailConfirmed: true, role: "Admin");
        var client = NewClient();
        Assert.Equal(HttpStatusCode.OK, (await LoginAsync(client, admin.Email!)).StatusCode);

        var enable = await client.PostAsync("/api/v1/auth/mfa/enable", null);
        Assert.Equal(HttpStatusCode.OK, enable.StatusCode);
        var setup = await enable.Content.ReadFromJsonAsync<JsonElement>();
        var key = setup.GetProperty("sharedKey").GetString()!;
        Assert.StartsWith("data:image/png;base64,", setup.GetProperty("qrCodeDataUrl").GetString());

        var verify = await client.PostAsJsonAsync("/api/v1/auth/mfa/verify", new { code = Totp(key) });
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);
        Assert.False((await verify.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("adminMfaRequired").GetBoolean());

        Assert.NotEqual(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/admin/audit-logs")).StatusCode);

        // A fresh login now asks for the code, and passes with it.
        var fresh = NewClient();
        var first = await LoginAsync(fresh, admin.Email!);
        Assert.True((await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("requiresMfa").GetBoolean());
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginAsync(fresh, admin.Email!, "000000")).StatusCode);
        var withCode = await LoginAsync(fresh, admin.Email!, Totp(key));
        Assert.Equal(HttpStatusCode.OK, withCode.StatusCode);
        Assert.NotEqual(HttpStatusCode.Forbidden, (await fresh.GetAsync("/api/v1/admin/audit-logs")).StatusCode);
    }

    /// <summary>RFC 6238 TOTP (SHA-1, 30 s, 6 digits), as authenticator apps compute it.</summary>
    private static string Totp(string base32Key)
    {
        var key = Base32Decode(base32Key);
        var step = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        var counter = BitConverter.GetBytes(step);
        if (BitConverter.IsLittleEndian) Array.Reverse(counter);
        var hash = HMACSHA1.HashData(key, counter);
        var offset = hash[^1] & 0x0F;
        var binary = ((hash[offset] & 0x7F) << 24) | (hash[offset + 1] << 16) | (hash[offset + 2] << 8) | hash[offset + 3];
        return (binary % 1_000_000).ToString("D6");
    }

    private static byte[] Base32Decode(string input)
    {
        const string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
        var clean = input.TrimEnd('=').ToUpperInvariant().Replace(" ", "");
        var bytes = new List<byte>();
        int buffer = 0, bits = 0;
        foreach (var c in clean)
        {
            buffer = (buffer << 5) | alphabet.IndexOf(c);
            bits += 5;
            if (bits >= 8) { bytes.Add((byte)(buffer >> (bits - 8))); bits -= 8; }
        }
        return [.. bytes];
    }
}
