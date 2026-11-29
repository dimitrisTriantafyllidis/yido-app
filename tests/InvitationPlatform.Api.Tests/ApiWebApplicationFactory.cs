using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests;

/// <summary>
/// Boots the API with EF InMemory so tests run on Linux CI without LocalDB/SQL Server.
/// </summary>
public class ApiWebApplicationFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureServices(services =>
        {
            foreach (var descriptor in services
                         .Where(d =>
                             d.ServiceType == typeof(DbContextOptions<ApplicationDbContext>) ||
                             d.ServiceType == typeof(IDbContextOptionsConfiguration<ApplicationDbContext>))
                         .ToList())
            {
                services.Remove(descriptor);
            }

            services.AddDbContext<ApplicationDbContext>(options =>
                options.UseInMemoryDatabase("InvitationPlatformApiTests"));

            // No SMTP server in tests: record emails instead of sending them.
            services.AddSingleton<IEmailSender, FakeEmailSender>();
        });
    }
}

public sealed class FakeEmailSender : IEmailSender
{
    public System.Collections.Concurrent.ConcurrentQueue<(string To, string Subject, string Html)> Sent { get; } = new();

    public Task SendAsync(string toEmail, string subject, string htmlBody, CancellationToken ct = default)
    {
        Sent.Enqueue((toEmail, subject, htmlBody));
        return Task.CompletedTask;
    }
}
