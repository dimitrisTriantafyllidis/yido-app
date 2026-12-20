using System.Net;
using System.Net.Http.Json;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests.Sql;

/// <summary>Everything one test tenant owns, with a marker string in every name.</summary>
public sealed record TenantData(
    Guid TenantId, string Email, Guid EventId, Guid GuestId, Guid GroupId, Guid VenueId, Guid PersonId,
    Guid TableId, Guid QuestionId, Guid RsvpId, Guid MediaId, Guid SectionId, string Marker);

public static class SqlTestData
{
    public const string Password = "Test1234!";

    /// <summary>Creates a confirmed owner with a tenant and one event holding one of everything.</summary>
    public static async Task<TenantData> CreateTenantAsync(IServiceProvider services, string marker)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();

        var email = $"{marker.ToLowerInvariant()}-{Guid.NewGuid():N}@example.com";
        var user = new ApplicationUser { UserName = email, Email = email, FirstName = marker, LastName = "Owner", EmailConfirmed = true };
        var created = await users.CreateAsync(user, Password);
        if (!created.Succeeded) throw new InvalidOperationException(string.Join(", ", created.Errors.Select(e => e.Description)));
        await users.AddToRoleAsync(user, "Owner");

        var ownerRole = await db.Roles.FirstAsync(r => r.Name == "Owner");
        var tenant = new Tenant { Id = Guid.NewGuid(), Name = marker, Slug = $"{marker.ToLowerInvariant()}-{Guid.NewGuid():N}"[..30] };
        db.Tenants.Add(tenant);
        db.UserTenants.Add(new UserTenant { Id = Guid.NewGuid(), UserId = user.Id, TenantId = tenant.Id, RoleId = ownerRole.Id, IsOwner = true });

        var evt = new Event
        {
            Id = Guid.NewGuid(), TenantId = tenant.Id, Title = $"{marker} wedding", EventType = EventType.Wedding,
            EventDate = DateTime.UtcNow.Date.AddMonths(6), Status = EventStatus.Draft
        };
        db.Events.Add(evt);
        db.Subscriptions.Add(new Subscription
        {
            Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, PackageId = Domain.Catalog.PackageCatalog.FreeId,
            Status = SubscriptionStatus.Active, ActivatedAt = DateTime.UtcNow, PaidAmount = 0
        });

        var group = new GuestGroup { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, Name = $"{marker} family" };
        var guest = new Guest { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, FirstName = marker, LastName = "Guest", GuestGroupId = group.Id, Email = $"g-{email}" };
        var venue = new Venue { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, Name = $"{marker} venue", VenueType = VenueType.Church };
        var person = new EventPerson { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, DisplayName = $"{marker} bride", Role = EventPersonRole.Bride };
        var table = new EventTable { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, Name = $"{marker} table" };
        var question = new RsvpQuestion { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, Prompt = $"{marker} question?" };
        var rsvp = new Rsvp { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, GuestId = guest.Id, AttendingReception = true, DietaryNotes = $"{marker} allergy" };
        var media = new MediaFile
        {
            Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, MediaType = MediaType.Image,
            OriginalFileName = $"{marker}.jpg", StoredFileName = $"tenants/{tenant.Id}/x.jpg", ContentType = "image/jpeg", FileSizeBytes = 10
        };
        db.AddRange(group, guest, venue, person, table, question, rsvp, media);

        var template = await db.InvitationTemplates.FirstOrDefaultAsync()
                       ?? db.InvitationTemplates.Add(new InvitationTemplate { Id = Guid.NewGuid(), Name = "Test", EventType = EventType.Wedding }).Entity;
        var version = new InvitationVersion { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = evt.Id, TemplateId = template.Id };
        var section = new InvitationSection { Id = Guid.NewGuid(), TenantId = tenant.Id, InvitationVersionId = version.Id, SectionType = "hero", ConfigurationJson = $"{{\"title\":\"{marker}\"}}" };
        db.AddRange(version, section);

        await db.SaveChangesAsync();
        return new TenantData(tenant.Id, email, evt.Id, guest.Id, group.Id, venue.Id, person.Id, table.Id,
            question.Id, rsvp.Id, media.Id, section.Id, marker);
    }

    public static async Task<HttpClient> SignInAsync(WebApplicationFactory<Program> factory, string email)
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password = Password });
        if (login.StatusCode != HttpStatusCode.OK)
            throw new InvalidOperationException($"Login failed: {login.StatusCode} {await login.Content.ReadAsStringAsync()}");
        return client;
    }

    /// <summary>An admin with 2FA, signed in with a code (admin rights need it).</summary>
    public static async Task<HttpClient> SignInAdminAsync(WebApplicationFactory<Program> factory)
    {
        var email = $"admin-{Guid.NewGuid():N}@example.com";
        string key;
        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var admin = new ApplicationUser { UserName = email, Email = email, FirstName = "Ad", LastName = "Min", EmailConfirmed = true, IsSystemAdmin = true };
            await users.CreateAsync(admin, Password);
            await users.AddToRoleAsync(admin, "Admin");
            await users.ResetAuthenticatorKeyAsync(admin);
            key = (await users.GetAuthenticatorKeyAsync(admin))!;
            await users.SetTwoFactorEnabledAsync(admin, true);
        }
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });
        var login = await client.PostAsJsonAsync("/api/v1/auth/login",
            new { email, password = Password, mfaCode = TestTotp.Code(key) });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return client;
    }
}
