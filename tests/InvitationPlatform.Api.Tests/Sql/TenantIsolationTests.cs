using System.Net;
using System.Net.Http.Json;
using System.Text;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit.Abstractions;

namespace InvitationPlatform.Api.Tests.Sql;

/// <summary>
/// Cross-tenant isolation (backlog §4, P0): signed in as tenant A, every customer endpoint is tried
/// against tenant B's ids. Each call must be refused or return none of B's data, and B's data
/// must be unchanged afterwards. Runs on real SQL Server, where the tenant query filters live.
/// </summary>
public class TenantIsolationTests(SqlServerApiFactory factory, ITestOutputHelper output) : IClassFixture<SqlServerApiFactory>
{
    private static readonly HttpStatusCode[] Refused =
        [HttpStatusCode.NotFound, HttpStatusCode.Forbidden, HttpStatusCode.BadRequest, HttpStatusCode.Unauthorized];

    private static IEnumerable<(string Name, HttpMethod Method, string Url, object? Body)> Attacks(TenantData b)
    {
        var e = $"/api/v1/events/{b.EventId}";
        // Reads
        yield return ("event", HttpMethod.Get, e, null);
        yield return ("event qr", HttpMethod.Get, $"{e}/qr", null);
        yield return ("guests", HttpMethod.Get, $"{e}/guests", null);
        yield return ("guest", HttpMethod.Get, $"{e}/guests/{b.GuestId}", null);
        yield return ("guests export", HttpMethod.Get, $"{e}/guests/export.xlsx", null);
        yield return ("groups", HttpMethod.Get, $"{e}/guest-groups", null);
        yield return ("group", HttpMethod.Get, $"{e}/guest-groups/{b.GroupId}", null);
        yield return ("venues", HttpMethod.Get, $"{e}/venues", null);
        yield return ("persons", HttpMethod.Get, $"{e}/persons", null);
        yield return ("tables", HttpMethod.Get, $"{e}/tables", null);
        yield return ("tables export", HttpMethod.Get, $"{e}/tables/export.xlsx", null);
        yield return ("rsvp questions", HttpMethod.Get, $"{e}/rsvp-questions", null);
        yield return ("rsvps", HttpMethod.Get, $"{e}/rsvps", null);
        yield return ("rsvp stats", HttpMethod.Get, $"{e}/rsvps/statistics", null);
        yield return ("media", HttpMethod.Get, $"{e}/media", null);
        yield return ("invitation", HttpMethod.Get, $"{e}/invitation", null);
        yield return ("subscription", HttpMethod.Get, $"/api/v1/subscriptions/event/{b.EventId}", null);
        yield return ("features", HttpMethod.Get, $"/api/v1/subscriptions/event/{b.EventId}/features", null);

        // Changes
        yield return ("update event", HttpMethod.Put, e, new { title = "HACKED", eventType = "Wedding", eventDate = (DateTime?)null });
        yield return ("publish event", HttpMethod.Patch, $"{e}/status", new { status = "Published" });
        yield return ("update guest", HttpMethod.Put, $"{e}/guests/{b.GuestId}", new { firstName = "HACKED", lastName = "x" });
        yield return ("delete guest", HttpMethod.Delete, $"{e}/guests/{b.GuestId}", null);
        yield return ("add guest", HttpMethod.Post, $"{e}/guests", new { firstName = "HACKED", lastName = "x" });
        yield return ("update group", HttpMethod.Put, $"{e}/guest-groups/{b.GroupId}", new { name = "HACKED" });
        yield return ("delete group", HttpMethod.Delete, $"{e}/guest-groups/{b.GroupId}", null);
        yield return ("update venue", HttpMethod.Put, $"{e}/venues/{b.VenueId}", new { name = "HACKED", venueType = "Church" });
        yield return ("delete venue", HttpMethod.Delete, $"{e}/venues/{b.VenueId}", null);
        yield return ("add venue", HttpMethod.Post, $"{e}/venues", new { name = "HACKED", venueType = "Church" });
        yield return ("update person", HttpMethod.Put, $"{e}/persons/{b.PersonId}", new { displayName = "HACKED", role = "Bride" });
        yield return ("delete person", HttpMethod.Delete, $"{e}/persons/{b.PersonId}", null);
        yield return ("update table", HttpMethod.Put, $"{e}/tables/{b.TableId}", new { name = "HACKED", capacity = 8 });
        yield return ("delete table", HttpMethod.Delete, $"{e}/tables/{b.TableId}", null);
        yield return ("assign table", HttpMethod.Post, $"{e}/tables/{b.TableId}/assign", new { guestId = b.GuestId, seatIndex = 0 });
        yield return ("update question", HttpMethod.Put, $"{e}/rsvp-questions/{b.QuestionId}", new { prompt = "HACKED", questionType = "text" });
        yield return ("delete question", HttpMethod.Delete, $"{e}/rsvp-questions/{b.QuestionId}", null);
        yield return ("manual rsvp", HttpMethod.Post, $"{e}/rsvps", new { guestId = b.GuestId, attendingReception = false });
        yield return ("add group", HttpMethod.Post, $"{e}/guest-groups", new { name = "HACKED" });
        yield return ("add table", HttpMethod.Post, $"{e}/tables", new { name = "HACKED", capacity = 8 });
        yield return ("add question", HttpMethod.Post, $"{e}/rsvp-questions", new { prompt = "HACKED", questionType = "text" });
        yield return ("add person", HttpMethod.Post, $"{e}/persons", new { displayName = "HACKED", role = "Bride" });
        yield return ("set cover", HttpMethod.Put, $"{e}/cover", new { mediaId = b.MediaId.ToString() });
        yield return ("guest import", HttpMethod.Post, $"{e}/guests/import?dryRun=false", null);
        yield return ("send invitations", HttpMethod.Post, $"{e}/guests/send-invitations", new { guestIds = new[] { b.GuestId } });
        yield return ("update media", HttpMethod.Put, $"{e}/media/{b.MediaId}", new { altText = "HACKED" });
        yield return ("delete media", HttpMethod.Delete, $"{e}/media/{b.MediaId}", null);
        yield return ("update section", HttpMethod.Put, $"{e}/invitation/sections/{b.SectionId}", new { configurationJson = "{\"title\":\"HACKED\"}" });
        yield return ("publish invitation", HttpMethod.Post, $"{e}/invitation/publish", null);
        yield return ("delete event", HttpMethod.Delete, e, null);
    }

    [SqlFact]
    public async Task TenantA_CannotReadOrChange_TenantB()
    {
        var a = await SqlTestData.CreateTenantAsync(factory.Services, "ALPHA");
        var b = await SqlTestData.CreateTenantAsync(factory.Services, "BRAVOSECRET");
        var client = await SqlTestData.SignInAsync(factory, a.Email);

        var failures = new List<string>();
        foreach (var (name, method, url, body) in Attacks(b))
        {
            using var request = new HttpRequestMessage(method, url);
            if (body is not null) request.Content = JsonContent.Create(body);
            var response = await client.SendAsync(request);
            var text = response.Content.Headers.ContentType?.MediaType?.Contains("json") == true
                ? await response.Content.ReadAsStringAsync()
                : Encoding.Latin1.GetString(await response.Content.ReadAsByteArrayAsync());

            var refused = Refused.Contains(response.StatusCode);
            var leaked = text.Contains(b.Marker, StringComparison.OrdinalIgnoreCase);
            var okButEmpty = response.IsSuccessStatusCode && !leaked && method == HttpMethod.Get;
            output.WriteLine($"{(int)response.StatusCode} {method} {name}{(leaked ? "  LEAK" : "")}");
            if (leaked || !(refused || okButEmpty))
                failures.Add($"{name}: {(int)response.StatusCode}{(leaked ? " and returned tenant B data" : "")}");
        }

        // Nothing of B's changed or disappeared.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var evt = await db.Events.IgnoreQueryFilters().SingleAsync(x => x.Id == b.EventId);
        var guest = await db.Guests.IgnoreQueryFilters().SingleAsync(x => x.Id == b.GuestId);
        if (evt.Title.Contains("HACKED") || evt.IsDeleted || evt.Status != Domain.Enums.EventStatus.Draft) failures.Add("B's event was changed");
        if (guest.FirstName == "HACKED" || guest.IsDeleted || guest.EventTableId is not null) failures.Add("B's guest was changed");
        if (await db.Guests.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("a guest was added to B's event");
        if (await db.Venues.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("B's venues changed");
        if (!await db.GuestGroups.IgnoreQueryFilters().AnyAsync(x => x.Id == b.GroupId && x.Name.Contains(b.Marker))) failures.Add("B's group changed");
        if (!await db.EventPersons.IgnoreQueryFilters().AnyAsync(x => x.Id == b.PersonId && x.DisplayName.Contains(b.Marker))) failures.Add("B's person changed");
        if (!await db.EventTables.IgnoreQueryFilters().AnyAsync(x => x.Id == b.TableId && x.Name.Contains(b.Marker))) failures.Add("B's table changed");
        if (!await db.RsvpQuestions.IgnoreQueryFilters().AnyAsync(x => x.Id == b.QuestionId && x.Prompt.Contains(b.Marker))) failures.Add("B's question changed");
        if (await db.Rsvps.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("B's RSVPs changed");
        if (await db.GuestGroups.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("a group was added to B's event");
        if (await db.EventTables.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("a table was added to B's event");
        if (await db.RsvpQuestions.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("a question was added to B's event");
        if (await db.EventPersons.IgnoreQueryFilters().CountAsync(x => x.EventId == b.EventId) != 1) failures.Add("a person was added to B's event");
        if (evt.CoverImageUrl is not null) failures.Add("B's cover was changed");
        if (guest.InvitationSentAt is not null) failures.Add("an invitation was sent to B's guest");
        if (!await db.MediaFiles.IgnoreQueryFilters().AnyAsync(x => x.Id == b.MediaId && x.AltText == null)) failures.Add("B's media changed");
        if (!await db.InvitationSections.IgnoreQueryFilters().AnyAsync(x => x.Id == b.SectionId && x.ConfigurationJson!.Contains(b.Marker))) failures.Add("B's invitation changed");

        Assert.True(failures.Count == 0, "Isolation failures:\n" + string.Join("\n", failures));
    }

    [SqlFact]
    public async Task TenantA_StillSeesItsOwnData()
    {
        // Guards against a test that passes only because every request fails.
        var a = await SqlTestData.CreateTenantAsync(factory.Services, "OWNCHECK");
        var client = await SqlTestData.SignInAsync(factory, a.Email);

        var guests = await client.GetStringAsync($"/api/v1/events/{a.EventId}/guests");
        Assert.Contains(a.Marker, guests);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/v1/events/{a.EventId}")).StatusCode);
    }
}
