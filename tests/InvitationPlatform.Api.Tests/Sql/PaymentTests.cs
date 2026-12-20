using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Catalog;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests.Sql;

/// <summary>Buying, upgrading and refunding through the API with a fake Stripe (backlog §2.3, §4).</summary>
public class PaymentTests : IClassFixture<SqlServerApiFactory>
{
    private sealed class FakeStripe : IStripeCheckoutService
    {
        public ConcurrentQueue<(Guid OrderId, decimal Amount, string? PriceId)> Sessions { get; } = new();
        public ConcurrentQueue<string> Refunds { get; } = new();
        public bool IsConfigured => true;

        private Task<StripeCheckoutSessionResult> Open(Guid orderId, decimal amount, string? priceId)
        {
            Sessions.Enqueue((orderId, amount, priceId));
            return Task.FromResult(new StripeCheckoutSessionResult($"cs_{orderId:N}", "https://checkout.stripe.test/pay"));
        }

        public Task<StripeCheckoutSessionResult> CreatePackageCheckoutAsync(Guid orderId, Guid subscriptionId, string packageName, decimal amountEur, string? stripePriceId, string successUrl, string cancelUrl, IDictionary<string, string> metadata, CancellationToken ct = default) => Open(orderId, amountEur, stripePriceId);
        public Task<StripeCheckoutSessionResult> CreateAddOnCheckoutAsync(Guid orderId, string addOnName, decimal amountEur, string? stripePriceId, string successUrl, string cancelUrl, IDictionary<string, string> metadata, CancellationToken ct = default) => Open(orderId, amountEur, stripePriceId);

        /// <summary>The test's webhook body is the result itself.</summary>
        public Task<StripeWebhookResult?> ParseWebhookAsync(string json, string signatureHeader, CancellationToken ct = default) =>
            Task.FromResult(JsonSerializer.Deserialize<StripeWebhookResult>(json));

        public Task RefundAsync(string paymentIntentId, CancellationToken ct = default)
        {
            Refunds.Enqueue(paymentIntentId);
            return Task.CompletedTask;
        }
    }

    private readonly FakeStripe _stripe = new();
    private readonly WebApplicationFactory<Program> _app;

    public PaymentTests(SqlServerApiFactory factory) =>
        _app = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<IStripeCheckoutService>(_stripe)));

    private static object Purchase(Guid eventId, Guid packageId, object? billing = null, bool terms = true, bool waiver = true) => new
    {
        eventId, packageId, acceptTerms = terms, acceptWithdrawalWaiver = waiver,
        billing = billing ?? new { country = "GR", name = "Ελένη Δοκιμή" }
    };

    private async Task<Guid> StartAsync(HttpClient client, Guid eventId, Guid packageId)
    {
        var response = await client.PostAsJsonAsync("/api/v1/checkout/create-session", Purchase(eventId, packageId));
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("orderId").GetGuid();
    }

    private async Task WebhookAsync(Guid orderId, decimal? paid, string type = "checkout.session.completed", string status = "paid")
    {
        var result = new StripeWebhookResult($"evt_{Guid.NewGuid():N}", type, $"cs_{orderId:N}", $"pi_{orderId:N}",
            new Dictionary<string, string> { ["orderId"] = orderId.ToString() }, paid, status);
        var response = await _app.CreateClient().PostAsync("/api/v1/checkout/webhook", new StringContent(JsonSerializer.Serialize(result)));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private async Task<Guid> BuyAsync(HttpClient client, Guid eventId, Guid packageId, decimal? paid = null)
    {
        var orderId = await StartAsync(client, eventId, packageId);
        await WebhookAsync(orderId, paid ?? _stripe.Sessions.Last(s => s.OrderId == orderId).Amount);
        return orderId;
    }

    private async Task<string?> TierAsync(HttpClient client, Guid eventId) =>
        (await client.GetFromJsonAsync<JsonElement>($"/api/v1/subscriptions/event/{eventId}")).GetProperty("packageTier").GetString();

    private async Task<T> DbAsync<T>(Func<ApplicationDbContext, Task<T>> read)
    {
        using var scope = _app.Services.CreateScope();
        return await read(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    private Task<Order> OrderAsync(Guid id) => DbAsync(db => db.Orders.IgnoreQueryFilters().SingleAsync(o => o.Id == id));

    private async Task<(TenantData Owner, HttpClient Client)> OwnerAsync(string marker)
    {
        var owner = await SqlTestData.CreateTenantAsync(_app.Services, marker);
        return (owner, await SqlTestData.SignInAsync(_app, owner.Email));
    }

    [SqlFact]
    public async Task Upgrades_ChargeOnlyTheDifference()
    {
        var (owner, client) = await OwnerAsync("UPGRADE");
        await DbAsync(db => db.Packages.Where(p => p.Id == PackageCatalog.GoldId)
            .ExecuteUpdateAsync(u => u.SetProperty(p => p.StripePriceId, "price_gold_full")));

        var silver = await BuyAsync(client, owner.EventId, PackageCatalog.SilverId);
        var gold = await BuyAsync(client, owner.EventId, PackageCatalog.GoldId);
        var platinum = await BuyAsync(client, owner.EventId, PackageCatalog.PlatinumId);

        Assert.Equal([49m, 70m, 80m], new[] { silver, gold, platinum }.Select(id => _stripe.Sessions.Single(s => s.OrderId == id).Amount));
        // Stripe's fixed price is the full one: it must not be used for an upgrade.
        Assert.Null(_stripe.Sessions.Single(s => s.OrderId == gold).PriceId);
        Assert.Equal("Platinum", await TierAsync(client, owner.EventId));
        Assert.Equal(1, await DbAsync(db => db.Subscriptions.IgnoreQueryFilters()
            .CountAsync(s => s.EventId == owner.EventId && s.Status == SubscriptionStatus.Active)));
    }

    [SqlFact]
    public async Task PromotionCode_StoresWhatWasReallyPaid_WithVat()
    {
        var (owner, client) = await OwnerAsync("PROMO");
        var silver = await BuyAsync(client, owner.EventId, PackageCatalog.SilverId, paid: 24.50m);

        var order = await OrderAsync(silver);
        Assert.Equal((24.50m, 19.76m, 4.74m, 0.24m), (order.Amount, order.NetAmount, order.VatAmount, order.VatRate));

        // The discount is not counted as paid when upgrading.
        var quote = await client.GetFromJsonAsync<JsonElement>(
            $"/api/v1/checkout/quote?eventId={owner.EventId}&packageId={PackageCatalog.GoldId}");
        Assert.Equal(94.50m, quote.GetProperty("total").GetDecimal());
    }

    [SqlFact]
    public async Task DelayedPayment_ActivatesOnlyWhenTheMoneyArrives()
    {
        var (owner, client) = await OwnerAsync("SEPA");
        var orderId = await StartAsync(client, owner.EventId, PackageCatalog.SilverId);

        await WebhookAsync(orderId, 49m, status: "unpaid");
        Assert.Equal(OrderStatus.Pending, (await OrderAsync(orderId)).Status);
        Assert.Equal("Free", await TierAsync(client, owner.EventId)); // and the open checkout does not hide it

        await WebhookAsync(orderId, 49m, "checkout.session.async_payment_succeeded");
        Assert.Equal("Silver", await TierAsync(client, owner.EventId));
    }

    [SqlFact]
    public async Task Refund_TakesThePackageBack_UpgradeFirst()
    {
        var (owner, client) = await OwnerAsync("REFUND");
        var admin = await SqlTestData.SignInAdminAsync(_app);
        var silver = await BuyAsync(client, owner.EventId, PackageCatalog.SilverId);
        var gold = await BuyAsync(client, owner.EventId, PackageCatalog.GoldId);

        Task<HttpResponseMessage> Refund(Guid id) => admin.PostAsync($"/api/v1/admin/orders/{id}/refund", null);

        Assert.Equal(HttpStatusCode.Conflict, (await Refund(silver)).StatusCode);
        Assert.Empty(_stripe.Refunds); // refused before any money moved

        Assert.Equal(HttpStatusCode.OK, (await Refund(gold)).StatusCode);
        Assert.Equal("Silver", await TierAsync(client, owner.EventId));
        Assert.Equal(HttpStatusCode.OK, (await Refund(silver)).StatusCode);
        Assert.Equal("Free", await TierAsync(client, owner.EventId));
        Assert.Equal([$"pi_{gold:N}", $"pi_{silver:N}"], _stripe.Refunds);

        // A late or repeated webhook must not give a refunded package back.
        await WebhookAsync(silver, 49m);
        Assert.Equal("Free", await TierAsync(client, owner.EventId));
        Assert.Equal(HttpStatusCode.Conflict, (await Refund(silver)).StatusCode);
    }

    [SqlFact]
    public async Task OldCheckoutPaidLate_DoesNotDowngrade()
    {
        var (owner, client) = await OwnerAsync("STALE");
        var oldSilver = await StartAsync(client, owner.EventId, PackageCatalog.SilverId);
        await BuyAsync(client, owner.EventId, PackageCatalog.GoldId);

        await WebhookAsync(oldSilver, 49m);

        Assert.Equal("Gold", await TierAsync(client, owner.EventId));
        Assert.Equal(OrderStatus.Paid, (await OrderAsync(oldSilver)).Status);
        Assert.True(await DbAsync(db => db.AuditLogs.AnyAsync(a =>
            a.Action == "checkout.paid_but_not_needed" && a.EntityId == oldSilver.ToString())));
    }

    [SqlFact]
    public async Task AddOn_IsGivenOnPayment_AndTakenBackOnRefund()
    {
        var (owner, client) = await OwnerAsync("ADDON");
        var addOnId = await DbAsync(async db =>
        {
            var addOn = new AddOnProduct { Id = Guid.NewGuid(), Key = $"t{Guid.NewGuid():N}", DisplayName = "+100", PriceAmount = 19, FeatureKey = "max_guests", IntegerDelta = 100 };
            db.AddOnProducts.Add(addOn);
            await db.SaveChangesAsync();
            return addOn.Id;
        });
        async Task<int> Limit() => (await client.GetFromJsonAsync<JsonElement>($"/api/v1/subscriptions/event/{owner.EventId}/features"))
            .GetProperty("features").GetProperty("max_guests").GetProperty("integerValue").GetInt32();

        var response = await client.PostAsJsonAsync("/api/v1/checkout/add-on", new
        {
            eventId = owner.EventId, addOnId, acceptTerms = true, acceptWithdrawalWaiver = true,
            billing = new { country = "GR", name = "Ελένη" }
        });
        var orderId = (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("orderId").GetGuid();
        await WebhookAsync(orderId, 19m);
        Assert.Equal(130, await Limit());

        var admin = await SqlTestData.SignInAdminAsync(_app);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/v1/admin/orders/{orderId}/refund", null)).StatusCode);
        Assert.Equal(30, await Limit());
    }

    [SqlFact]
    public async Task Checkout_RefusesMissingConsent_OtherCountries_AndBadInvoiceDetails()
    {
        var (owner, client) = await OwnerAsync("RULES");
        async Task<string?> CodeFor(object body)
        {
            var r = await client.PostAsJsonAsync("/api/v1/checkout/create-session", body);
            Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
            return (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();
        }
        var (e, p) = (owner.EventId, PackageCatalog.SilverId);

        Assert.Equal("terms_required", await CodeFor(Purchase(e, p, terms: false)));
        Assert.Equal("waiver_required", await CodeFor(Purchase(e, p, waiver: false)));
        Assert.Equal("country_not_supported", await CodeFor(Purchase(e, p, new { country = "DE", name = "Hans" })));
        Assert.Equal("invalid_vat_number", await CodeFor(Purchase(e, p, new
            { country = "GR", name = "A", wantsInvoice = true, companyName = "X", vatNumber = "123456789", taxOffice = "Α", address = "Β" })));
        Assert.Equal("invoice_details_required", await CodeFor(Purchase(e, p, new
            { country = "GR", name = "A", wantsInvoice = true, vatNumber = "094014201" })));
        Assert.Empty(_stripe.Sessions);
    }

    [SqlFact]
    public async Task PaidOrder_KeepsConsentAndInvoice_AndSendsOneConfirmation()
    {
        var (owner, client) = await OwnerAsync("CONFIRM");
        var start = await client.PostAsJsonAsync("/api/v1/checkout/create-session", Purchase(owner.EventId, PackageCatalog.GoldId, new
            { country = "GR", name = "Ελένη", wantsInvoice = true, companyName = "Δοκιμή ΙΚΕ", vatNumber = "094014201", taxOffice = "Α' Αθηνών", address = "Σταδίου 1, 10562 Αθήνα" }));
        var orderId = (await start.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("orderId").GetGuid();
        await WebhookAsync(orderId, 119m);
        await WebhookAsync(orderId, 119m);

        var order = await OrderAsync(orderId);
        Assert.Equal(("Δοκιμή ΙΚΕ", "094014201"), (order.CompanyName, order.VatNumber));
        Assert.Equal(Billing.WithdrawalWaiverText, order.WithdrawalWaiverText);
        Assert.NotNull(order.WithdrawalWaiverAt);
        Assert.NotNull(order.ConfirmationSentAt);

        var sent = (FakeEmailSender)_app.Services.GetRequiredService<IEmailSender>();
        var mail = Assert.Single(sent.Sent, m => m.To == owner.Email);
        Assert.Contains("Gold", mail.Subject);
        Assert.Contains("119,00 €", mail.Html);
        Assert.Contains("23,03 €", mail.Html); // VAT inside 119
    }

    [SqlFact]
    public async Task Admin_CannotBuyAsTheCustomer()
    {
        var (owner, _) = await OwnerAsync("IMPBUY");
        var admin = await SqlTestData.SignInAdminAsync(_app);
        await admin.PostAsJsonAsync($"/api/v1/admin/impersonate/{owner.TenantId}", new { reason = "Support ticket 77: package" });

        var response = await admin.PostAsJsonAsync("/api/v1/checkout/create-session", Purchase(owner.EventId, PackageCatalog.SilverId));
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
