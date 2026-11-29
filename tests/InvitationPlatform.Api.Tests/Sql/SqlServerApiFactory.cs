using InvitationPlatform.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Api.Tests.Sql;

/// <summary>
/// Where the real SQL Server tests run (backlog §4): the connection string in YIDO_TEST_SQL
/// (CI starts a SQL Server container), otherwise LocalDB on Windows. Without either they are skipped.
/// </summary>
public static class TestSql
{
    public static string? ServerConnection =>
        Environment.GetEnvironmentVariable("YIDO_TEST_SQL") is { Length: > 0 } cs ? cs
        : OperatingSystem.IsWindows() ? @"Server=(localdb)\MSSQLLocalDB;Trusted_Connection=True;TrustServerCertificate=True"
        : null;

    public static bool Available => ServerConnection is not null;
}

/// <summary>A [Fact] that is skipped when no SQL Server is available.</summary>
public sealed class SqlFactAttribute : FactAttribute
{
    public SqlFactAttribute()
    {
        if (!TestSql.Available) Skip = "No SQL Server: set YIDO_TEST_SQL or run on Windows with LocalDB.";
    }
}

/// <summary>
/// Boots the API against a fresh SQL Server database built by the real EF migrations, so the
/// tests cover query filters, foreign keys, unique indexes and migrations as production runs them.
/// The database is dropped afterwards.
/// </summary>
public sealed class SqlServerApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _connectionString;

    public SqlServerApiFactory()
    {
        var builder = new SqlConnectionStringBuilder(TestSql.ServerConnection ?? "Server=none")
        {
            InitialCatalog = $"YidoTests_{Guid.NewGuid():N}"
        };
        _connectionString = builder.ConnectionString;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureServices(services =>
        {
            foreach (var d in services.Where(d =>
                         d.ServiceType == typeof(DbContextOptions<ApplicationDbContext>) ||
                         d.ServiceType == typeof(IDbContextOptionsConfiguration<ApplicationDbContext>)).ToList())
                services.Remove(d);

            services.AddDbContext<ApplicationDbContext>(o => o.UseSqlServer(_connectionString,
                b => b.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName)));
            services.AddSingleton<Application.Common.Interfaces.IEmailSender, FakeEmailSender>();
        });
    }

    public async Task InitializeAsync()
    {
        if (!TestSql.Available) return;
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.Database.MigrateAsync();
        await DatabaseSeeder.SyncPackageCatalogAsync(db);
        await DatabaseSeeder.EnsureRolesAsync(Services);
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        if (TestSql.Available)
        {
            using var scope = Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.EnsureDeletedAsync();
        }
        await base.DisposeAsync();
    }
}
