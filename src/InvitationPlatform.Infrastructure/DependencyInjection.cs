using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Infrastructure.Email;
using InvitationPlatform.Infrastructure.Identity;
using InvitationPlatform.Infrastructure.Payments;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace InvitationPlatform.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddDbContext<ApplicationDbContext>(options =>
            options.UseSqlServer(
                configuration.GetConnectionString("DefaultConnection"),
                b => b.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName)));

        services.AddIdentityCore<ApplicationUser>(options =>
        {
            options.Password.RequireDigit = true;
            options.Password.RequireLowercase = true;
            options.Password.RequireUppercase = true;
            options.Password.RequireNonAlphanumeric = false;
            options.Password.RequiredLength = 8;
            options.User.RequireUniqueEmail = true;
            // Unverified accounts cannot sign in (backlog §2.9). Development registrations are auto-confirmed.
            options.SignIn.RequireConfirmedEmail = true;
            options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
            options.Lockout.MaxFailedAccessAttempts = 5;
            options.Lockout.AllowedForNewUsers = true;
        })
        .AddRoles<ApplicationRole>()
        .AddEntityFrameworkStores<ApplicationDbContext>()
        .AddSignInManager()
        .AddDefaultTokenProviders();

        services.AddAuthentication(IdentityConstants.ApplicationScheme)
            .AddIdentityCookies();

        services.ConfigureApplicationCookie(options =>
        {
            options.Cookie.HttpOnly = true;
            options.Cookie.Name = "yido.auth";
            options.ExpireTimeSpan = TimeSpan.FromHours(8);
            options.SlidingExpiration = true;

            // Web and API are different hosts on Azure; cookies must be sent cross-site.
            var envName = configuration["ASPNETCORE_ENVIRONMENT"] ?? "";
            var hosted = envName.Equals("Staging", StringComparison.OrdinalIgnoreCase)
                         || envName.Equals("Production", StringComparison.OrdinalIgnoreCase);
            if (hosted)
            {
                options.Cookie.SameSite = Microsoft.AspNetCore.Http.SameSiteMode.None;
                options.Cookie.SecurePolicy = Microsoft.AspNetCore.Http.CookieSecurePolicy.Always;
            }
            else
            {
                options.Cookie.SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Lax;
            }
            options.Events.OnRedirectToLogin = context =>
            {
                context.Response.StatusCode = 401;
                return Task.CompletedTask;
            };
            options.Events.OnRedirectToAccessDenied = context =>
            {
                context.Response.StatusCode = 403;
                return Task.CompletedTask;
            };
        });

        services.AddAuthorizationBuilder()
            .AddPolicy("RequireAdmin", policy => policy.RequireRole("Admin"))
            .AddPolicy("RequireAuthenticated", policy => policy.RequireAuthenticatedUser());

        services.AddScoped<ITenantContext, TenantContext>();
        services.AddScoped<IFeatureEntitlementService, FeatureEntitlementService>();
        services.AddScoped<EventLifecycleService>();
        services.AddScoped<FunnelTracker>();
        services.AddScoped<Payments.OrderService>();
        
        // Email sender: use SendGrid in production, SMTP (Mailpit) in development
        var emailProvider = configuration["Email:Provider"]?.ToLowerInvariant();
        if (emailProvider == "sendgrid" && !string.IsNullOrWhiteSpace(configuration["Email:SendGrid:ApiKey"]))
        {
            services.AddScoped<IEmailSender, SendGridEmailSender>();
        }
        else
        {
            services.AddScoped<IEmailSender, SmtpEmailSender>();
        }
        
        services.AddScoped<IStripeCheckoutService, StripeCheckoutService>();
        services.AddSingleton<IQrCodeService, QrCodeService>();
        services.AddScoped<IAuditService, AuditService>();
        services.AddScoped<Jobs.HangfireJobRunner>();

        // Turnstile CAPTCHA: enabled if SecretKey is configured
        services.AddHttpClient("Turnstile");
        if (!string.IsNullOrWhiteSpace(configuration["Captcha:Turnstile:SecretKey"]))
        {
            services.AddScoped<ITurnstileService, TurnstileService>();
        }
        else
        {
            services.AddScoped<ITurnstileService, NoOpTurnstileService>();
        }

        return services;
    }
}
