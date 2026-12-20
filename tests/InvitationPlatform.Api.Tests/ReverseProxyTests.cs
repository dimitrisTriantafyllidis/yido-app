using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;

namespace InvitationPlatform.Api.Tests;

/// <summary>Behind the Azure ingress, rate limits must count per visitor, not per proxy.</summary>
public class ReverseProxyTests(ApiWebApplicationFactory factory) : IClassFixture<ApiWebApplicationFactory>
{
    private static Task<HttpResponseMessage> RsvpFrom(HttpClient client, string forwardedFor)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/public/rsvp")
        {
            Content = JsonContent.Create(new { eventSlug = "does-not-exist", publicGuestName = "A" })
        };
        request.Headers.Add("X-Forwarded-For", forwardedFor);
        return client.SendAsync(request);
    }

    [Fact]
    public async Task RateLimit_IsPerVisitor_AndCannotBeDodgedWithAFakeHeader()
    {
        using var app = factory.WithWebHostBuilder(b => b.UseSetting("ReverseProxy:Hops", "1"));
        var client = app.CreateClient();

        for (var i = 0; i < 5; i++)
            Assert.Equal(HttpStatusCode.NotFound, (await RsvpFrom(client, "203.0.113.1")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await RsvpFrom(client, "203.0.113.1")).StatusCode);

        // Another guest is not affected.
        Assert.Equal(HttpStatusCode.NotFound, (await RsvpFrom(client, "203.0.113.2")).StatusCode);

        // The proxy appends the real address last, so a made-up first address changes nothing.
        Assert.Equal(HttpStatusCode.TooManyRequests, (await RsvpFrom(client, "198.51.100.9, 203.0.113.1")).StatusCode);
    }
}
