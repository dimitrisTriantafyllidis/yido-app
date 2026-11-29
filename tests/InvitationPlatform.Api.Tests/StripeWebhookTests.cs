using System.Net;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests;

public class StripeWebhookTests(ApiWebApplicationFactory factory) : IClassFixture<ApiWebApplicationFactory>
{
    private sealed class FakeStripe(StripeWebhookResult result) : IStripeCheckoutService
    {
        public bool IsConfigured => true;
        public Task<StripeCheckoutSessionResult> CreatePackageCheckoutAsync(Guid orderId, Guid subscriptionId, string packageName, decimal amountEur, string? stripePriceId, string successUrl, string cancelUrl, IDictionary<string, string> metadata, CancellationToken ct = default) => throw new NotSupportedException();
        public Task<StripeCheckoutSessionResult> CreateAddOnCheckoutAsync(Guid orderId, string addOnName, decimal amountEur, string? stripePriceId, string successUrl, string cancelUrl, IDictionary<string, string> metadata, CancellationToken ct = default) => throw new NotSupportedException();
        public Task<StripeWebhookResult?> ParseWebhookAsync(string json, string signatureHeader, CancellationToken ct = default) => Task.FromResult<StripeWebhookResult?>(result);
        public Task RefundAsync(string paymentIntentId, CancellationToken ct = default) => Task.CompletedTask;
    }

    private WebApplicationFactory<Program> WithStripe(StripeWebhookResult result) =>
        factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
            s.AddSingleton<IStripeCheckoutService>(new FakeStripe(result))));

    private static async Task<(Guid OrderId, Guid SubscriptionId)> SeedPendingPackageOrderAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var tenant = new Tenant { Id = Guid.NewGuid(), Name = "T", Slug = $"t-{Guid.NewGuid():N}" };
        var ev = new Event { Id = Guid.NewGuid(), TenantId = tenant.Id, Title = "Wedding" };
        var package = new Package { Id = Guid.NewGuid(), Name = $"p-{Guid.NewGuid():N}", DisplayName = "Silver", PriceAmount = 49 };
        var sub = new Subscription { Id = Guid.NewGuid(), TenantId = tenant.Id, EventId = ev.Id, PackageId = package.Id };
        var order = new Order { Id = Guid.NewGuid(), TenantId = tenant.Id, SubscriptionId = sub.Id, OrderType = OrderType.Package, Amount = 49 };

        db.AddRange(tenant, ev, package, sub, order);
        await db.SaveChangesAsync();
        return (order.Id, sub.Id);
    }

    [Fact]
    public async Task ReplayedWebhook_ActivatesOrderOnce()
    {
        var eventId = $"evt_{Guid.NewGuid():N}";
        var placeholder = WithStripe(new StripeWebhookResult(eventId, "x", null, null, new Dictionary<string, string>()));
        var (orderId, subId) = await SeedPendingPackageOrderAsync(placeholder.Services);

        var app = WithStripe(new StripeWebhookResult(
            eventId, "checkout.session.completed", "cs_test_1", "pi_test_1",
            new Dictionary<string, string> { ["orderId"] = orderId.ToString() }));
        // Both factories share the same InMemory database name, so seeded data is visible.
        var client = app.CreateClient();

        var first = await client.PostAsync("/api/v1/checkout/webhook", new StringContent("{}"));
        var second = await client.PostAsync("/api/v1/checkout/webhook", new StringContent("{}"));

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(HttpStatusCode.OK, second.StatusCode);

        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var order = await db.Orders.IgnoreQueryFilters().SingleAsync(o => o.Id == orderId);
        var sub = await db.Subscriptions.IgnoreQueryFilters().SingleAsync(s => s.Id == subId);

        Assert.Equal(OrderStatus.Paid, order.Status);
        Assert.Equal(SubscriptionStatus.Active, sub.Status);
        Assert.Equal(1, await db.ProcessedStripeEvents.CountAsync(e => e.StripeEventId == eventId));
        Assert.Equal(1, await db.AuditLogs.CountAsync(a => a.Action == "checkout.activated" && a.EntityId == orderId.ToString()));
    }

    [Fact]
    public async Task DevComplete_IsNotFound_WhenBypassIsOffByDefault()
    {
        var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        var response = await client.GetAsync($"/api/v1/checkout/dev-complete/{Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
