using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using Hangfire;
using InvitationPlatform.Application.Auth.DTOs;
using InvitationPlatform.Application.Common;
using InvitationPlatform.Application.Common.Interfaces;
using InvitationPlatform.Domain.Common;
using InvitationPlatform.Domain.Entities;
using InvitationPlatform.Domain.Enums;
using InvitationPlatform.Infrastructure.Identity;
using InvitationPlatform.Infrastructure.Jobs;
using InvitationPlatform.Infrastructure.Persistence;
using InvitationPlatform.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;

namespace InvitationPlatform.Api.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public class AuthController(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    ApplicationDbContext db,
    IEmailSender emailSender,
    IConfiguration configuration,
    IWebHostEnvironment env,
    ITenantContext tenantContext,
    IQrCodeService qrCodes,
    ITurnstileService turnstile,
    ILogger<AuthController> logger,
    FunnelTracker funnel) : ControllerBase
{
    /// <summary>After this many failed passwords, login also needs a Turnstile check.</summary>
    private const int CaptchaAfterFailedLogins = 2;

    private string TermsVersion => configuration["Legal:TermsVersion"] ?? "unversioned";

    /// <summary>Null when the Turnstile check passed (or Turnstile is not configured).</summary>
    private async Task<IActionResult?> CheckTurnstileAsync(string? token)
    {
        if (!turnstile.IsEnabled) return null;
        if (string.IsNullOrWhiteSpace(token))
            return BadRequest(new ProblemDetails
            {
                Title = "Please complete the security check.",
                Status = StatusCodes.Status400BadRequest,
                Extensions = { ["code"] = "captcha_required" }
            });
        var (ok, _) = await turnstile.VerifyAsync(token, HttpContext.Connection.RemoteIpAddress?.ToString());
        return ok
            ? null
            : BadRequest(new ProblemDetails
            {
                Title = "The security check failed. Please try again.",
                Status = StatusCodes.Status400BadRequest,
                Extensions = { ["code"] = "captcha_required" }
            });
    }

    [HttpPost("register")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new ProblemDetails { Title = "Email and password are required." });

        if (string.IsNullOrWhiteSpace(request.FirstName) || string.IsNullOrWhiteSpace(request.LastName))
            return BadRequest(new ProblemDetails { Title = "First name and last name are required." });

        if (!request.AcceptTerms)
            return BadRequest(new ProblemDetails
            {
                Title = "You need to accept the terms and the privacy policy.",
                Extensions = { ["code"] = "terms_required" }
            });

        if (await CheckTurnstileAsync(request.TurnstileToken) is { } captcha) return captcha;

        var existingUser = await userManager.FindByEmailAsync(request.Email);
        if (existingUser != null)
            return Conflict(new ProblemDetails { Title = "An account with this email already exists." });

        var user = new ApplicationUser
        {
            UserName = request.Email,
            Email = request.Email,
            FirstName = request.FirstName,
            LastName = request.LastName,
            Locale = request.Locale,
            EmailConfirmed = AutoConfirmEmail,
            TermsVersion = TermsVersion,
            TermsAcceptedAt = DateTime.UtcNow
        };

        var result = await userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Registration failed.",
                Extensions = { ["errors"] = result.Errors.Select(e => e.Description).ToArray() }
            });
        }

        await userManager.AddToRoleAsync(user, "Owner");

        var tenantName = request.OrganizationName ?? $"{request.FirstName} {request.LastName}";
        var slug = GenerateSlug(tenantName);

        var tenant = new Tenant
        {
            Id = Guid.NewGuid(),
            Name = tenantName,
            Slug = slug,
            Status = TenantStatus.Active,
            Locale = request.Locale,
            UtmSource = Clip(request.UtmSource),
            UtmMedium = Clip(request.UtmMedium),
            UtmCampaign = Clip(request.UtmCampaign)
        };
        db.Tenants.Add(tenant);

        var ownerRole = await db.Roles.FirstAsync(r => r.Name == "Owner");

        var userTenant = new UserTenant
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TenantId = tenant.Id,
            RoleId = ownerRole.Id,
            IsOwner = true,
            Tenant = tenant
        };
        db.UserTenants.Add(userTenant);

        await db.SaveChangesAsync();
        await funnel.TrackAsync(FunnelSteps.SignedUp, tenant.Id, detail: tenant.UtmSource);

        if (!user.EmailConfirmed)
        {
            // The account cannot sign in until the email link is opened.
            await SendEmailVerificationAsync(user);
            return Ok(new { requiresEmailVerification = true, email = user.Email });
        }

        await signInManager.SignInAsync(user, isPersistent: false);

        return Ok(await BuildAuthResponse(user, sessionHasMfa: false));
    }

    [HttpPost("resend-verification")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResendVerification([FromBody] ResendVerificationRequest request)
    {
        var user = string.IsNullOrWhiteSpace(request.Email) ? null : await userManager.FindByEmailAsync(request.Email);
        if (user is not null && !user.IsDeleted && !user.EmailConfirmed)
            await SendEmailVerificationAsync(user);

        // Same answer whether or not the account exists, so emails cannot be probed.
        return Ok(new { message = "If the account exists and is not verified, a new link has been sent." });
    }

    /// <summary>
    /// Skips the confirmation email. On by default in Development, set in appsettings.Staging.json
    /// because staging sends no email, and never possible in Production.
    /// </summary>
    private bool AutoConfirmEmail =>
        !env.IsProduction() && configuration.GetValue("Security:AutoConfirmEmail", env.IsDevelopment());

    private async Task SendEmailVerificationAsync(ApplicationUser user)
    {
        var token = await userManager.GenerateEmailConfirmationTokenAsync(user);
        var frontend = configuration["Frontend:Url"] ?? "http://localhost:3000";
        var encoded = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
        var verifyUrl = $"{frontend.TrimEnd('/')}/verify-email?email={Uri.EscapeDataString(user.Email!)}&token={encoded}";
        try
        {
            BackgroundJob.Enqueue<HangfireJobRunner>(j => j.SendEmailVerification(user.Email!, verifyUrl));
        }
        catch
        {
            // No Hangfire (tests, misconfiguration): send directly. The account already exists, so a
            // mail failure must not fail the request; the user can ask for a new link from login.
            try
            {
                await emailSender.SendAsync(user.Email!, "Επιβεβαίωση email — YIDO",
                    $"<p><a href=\"{HtmlEncoder.Default.Encode(verifyUrl)}\">Επιβεβαίωση</a></p>");
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Could not send the verification email to {Email}", PiiMask.Email(user.Email));
            }
        }
    }

    [HttpPost("verify-email")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailRequest request)
    {
        var user = await userManager.FindByEmailAsync(request.Email);
        if (user is null)
            return BadRequest(new ProblemDetails { Title = "Invalid verification request." });

        string token;
        try
        {
            token = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(request.Token));
        }
        catch
        {
            token = request.Token;
        }

        var result = await userManager.ConfirmEmailAsync(user, token);
        if (!result.Succeeded)
            return BadRequest(new ProblemDetails { Title = "Email verification failed." });

        return Ok(new { message = "Email confirmed." });
    }

    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return BadRequest(new ProblemDetails { Title = "Email and password are required." });

        var user = await userManager.FindByEmailAsync(request.Email);
        if (user == null || user.IsDeleted)
            return Unauthorized(new ProblemDetails { Title = "Invalid email or password." });

        // After a few wrong passwords the account also needs the Turnstile check (backlog §2.9).
        if (user.AccessFailedCount >= CaptchaAfterFailedLogins
            && await CheckTurnstileAsync(request.TurnstileToken) is { } captcha)
            return captcha;

        var result = await signInManager.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true);

        if (result.IsLockedOut)
            return Problem("Account is temporarily locked. Please try again later.", statusCode: 429);

        // Sign-in is not allowed because the email is not verified yet. Identity reports this before
        // it checks the password, so check the password here: only the real owner learns the reason.
        if (result.IsNotAllowed && !user.EmailConfirmed)
        {
            if (!await userManager.CheckPasswordAsync(user, request.Password))
            {
                await userManager.AccessFailedAsync(user);
                return Unauthorized(new ProblemDetails { Title = "Invalid email or password." });
            }

            if (AutoConfirmEmail)
            {
                // An account from before confirmation was skipped here: confirm it and carry on.
                user.EmailConfirmed = true;
                await userManager.UpdateAsync(user);
                result = await signInManager.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true);
            }
            else return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Title = "Please verify your email before signing in.",
                Status = StatusCodes.Status403Forbidden,
                Extensions = { ["code"] = "email_not_confirmed" }
            });
        }

        if (!result.Succeeded)
            return Unauthorized(new ProblemDetails { Title = "Invalid email or password." });

        var passedMfa = false;
        if (await userManager.GetTwoFactorEnabledAsync(user))
        {
            if (string.IsNullOrWhiteSpace(request.MfaCode))
                return Ok(new { requiresMfa = true });

            var code = request.MfaCode.Replace(" ", "").Replace("-", "");
            var valid = await userManager.VerifyTwoFactorTokenAsync(
                user, TokenOptions.DefaultAuthenticatorProvider, code);
            if (!valid)
                return Unauthorized(new ProblemDetails { Title = "Invalid MFA code." });
            passedMfa = true;
        }

        if (passedMfa)
            await signInManager.SignInWithClaimsAsync(user, request.RememberMe, [MfaClaims.Claim()]);
        else
            await signInManager.SignInAsync(user, isPersistent: request.RememberMe);

        return Ok(await BuildAuthResponse(user, sessionHasMfa: passedMfa));
    }

    [HttpPost("logout")]
    [Authorize]
    public async Task<IActionResult> Logout()
    {
        await signInManager.SignOutAsync();
        return Ok(new { message = "Logged out successfully." });
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> GetCurrentUser()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null) return Unauthorized();

        var user = await userManager.FindByIdAsync(userId);
        if (user == null || user.IsDeleted) return Unauthorized();

        return Ok(await BuildAuthResponse(user));
    }

    [HttpPut("me")]
    [Authorize]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null) return Unauthorized();

        var user = await userManager.FindByIdAsync(userId);
        if (user == null) return Unauthorized();

        user.FirstName = request.FirstName;
        user.LastName = request.LastName;
        user.Locale = request.Locale;
        user.UpdatedAt = DateTime.UtcNow;

        await userManager.UpdateAsync(user);

        return Ok(await BuildAuthResponse(user));
    }

    [HttpPost("change-password")]
    [Authorize]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null) return Unauthorized();

        var user = await userManager.FindByIdAsync(userId);
        if (user == null) return Unauthorized();

        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Password change failed.",
                Extensions = { ["errors"] = result.Errors.Select(e => e.Description).ToArray() }
            });
        }

        return Ok(new { message = "Password changed successfully." });
    }

    [HttpPost("forgot-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        if (await CheckTurnstileAsync(request.TurnstileToken) is { } captcha) return captcha;

        var user = await userManager.FindByEmailAsync(request.Email);
        if (user != null)
        {
            var token = await userManager.GeneratePasswordResetTokenAsync(user);
            var frontend = configuration["Frontend:Url"] ?? "http://localhost:3000";
            var encoded = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
            var resetUrl =
                $"{frontend.TrimEnd('/')}/reset-password?email={Uri.EscapeDataString(user.Email!)}&token={encoded}";

            try
            {
                BackgroundJob.Enqueue<HangfireJobRunner>(j => j.SendPasswordResetEmail(user.Email!, resetUrl));
            }
            catch
            {
                await emailSender.SendAsync(user.Email!, "Επαναφορά κωδικού — YIDO",
                    $"<p><a href=\"{HtmlEncoder.Default.Encode(resetUrl)}\">Επαναφορά</a></p>");
            }
        }

        return Ok(new { message = "If the email exists, a password reset link has been sent." });
    }

    [HttpPost("reset-password")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request)
    {
        var user = await userManager.FindByEmailAsync(request.Email);
        if (user == null)
            return BadRequest(new ProblemDetails { Title = "Invalid reset request." });

        string token;
        try
        {
            token = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(request.Token));
        }
        catch
        {
            token = request.Token;
        }

        var result = await userManager.ResetPasswordAsync(user, token, request.NewPassword);
        if (!result.Succeeded)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Password reset failed.",
                Extensions = { ["errors"] = result.Errors.Select(e => e.Description).ToArray() }
            });
        }

        // Opening the reset link proves the user owns the email address.
        if (!user.EmailConfirmed)
        {
            user.EmailConfirmed = true;
            await userManager.UpdateAsync(user);
        }

        return Ok(new { message = "Password has been reset successfully." });
    }

    [HttpPost("invite")]
    [Authorize]
    public async Task<IActionResult> Invite([FromBody] InviteUserRequest request)
    {
        if (tenantContext.TenantId is null) return Forbid();

        var isOwner = await db.UserTenants.AnyAsync(ut =>
            ut.UserId == tenantContext.UserId && ut.TenantId == tenantContext.TenantId && ut.IsOwner);
        if (!isOwner && !tenantContext.IsSystemAdmin)
            return Forbid();

        if (string.IsNullOrWhiteSpace(request.Email))
            return BadRequest(new ProblemDetails { Title = "Email is required." });

        var roleName = string.IsNullOrWhiteSpace(request.Role) ? "Editor" : request.Role;
        var role = await db.Roles.FirstOrDefaultAsync(r => r.Name == roleName);
        if (role is null)
            return BadRequest(new ProblemDetails { Title = $"Role '{roleName}' not found." });

        var inviteToken = Guid.NewGuid().ToString("N");
        // Store pending invite as audit detail + claim-less token in AuditLogs for simplicity
        await db.AuditLogs.AddAsync(new AuditLog
        {
            Id = Guid.NewGuid(),
            ActorUserId = tenantContext.UserId,
            TenantId = tenantContext.TenantId,
            Action = "auth.invite_created",
            EntityType = "Invite",
            EntityId = inviteToken,
            Details = $"{request.Email}|{role.Id}|{roleName}"
        });
        await db.SaveChangesAsync();

        var frontend = configuration["Frontend:Url"] ?? "http://localhost:3000";
        var acceptUrl =
            $"{frontend.TrimEnd('/')}/accept-invite?token={inviteToken}&email={Uri.EscapeDataString(request.Email)}";

        try
        {
            await emailSender.SendAsync(request.Email, "Πρόσκληση — YIDO",
                $"<p>Σας προσκάλεσαν στο YIDO.</p><p><a href=\"{HtmlEncoder.Default.Encode(acceptUrl)}\">Αποδοχή</a></p>");
        }
        catch
        {
            // ignore send failures in dev without SMTP
        }

        return Ok(new { inviteToken, acceptUrl });
    }

    [HttpPost("accept-invite")]
    [EnableRateLimiting("auth")]
    public async Task<IActionResult> AcceptInvite([FromBody] AcceptInviteRequest request)
    {
        var invite = await db.AuditLogs
            .Where(a => a.Action == "auth.invite_created" && a.EntityId == request.Token)
            .OrderByDescending(a => a.CreatedAt)
            .FirstOrDefaultAsync();

        if (invite is null || invite.TenantId is null || string.IsNullOrWhiteSpace(invite.Details))
            return BadRequest(new ProblemDetails { Title = "Invalid or expired invite." });

        var parts = invite.Details.Split('|');
        if (parts.Length < 2 || !Guid.TryParse(parts[1], out var roleId))
            return BadRequest(new ProblemDetails { Title = "Invalid invite payload." });

        var email = parts[0];
        if (!string.Equals(email, request.Email, StringComparison.OrdinalIgnoreCase))
            return BadRequest(new ProblemDetails { Title = "Email does not match invite." });

        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
        {
            if (string.IsNullOrWhiteSpace(request.Password) || string.IsNullOrWhiteSpace(request.FirstName))
                return BadRequest(new ProblemDetails { Title = "New users must provide name and password." });
            if (!request.AcceptTerms)
                return BadRequest(new ProblemDetails
                {
                    Title = "You need to accept the terms and the privacy policy.",
                    Extensions = { ["code"] = "terms_required" }
                });

            user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                FirstName = request.FirstName,
                LastName = request.LastName ?? "",
                EmailConfirmed = true,
                TermsVersion = TermsVersion,
                TermsAcceptedAt = DateTime.UtcNow
            };
            var create = await userManager.CreateAsync(user, request.Password);
            if (!create.Succeeded)
                return BadRequest(new ProblemDetails { Title = "Could not create account." });
        }

        var exists = await db.UserTenants.AnyAsync(ut => ut.UserId == user.Id && ut.TenantId == invite.TenantId);
        if (!exists)
        {
            db.UserTenants.Add(new UserTenant
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                TenantId = invite.TenantId.Value,
                RoleId = roleId,
                IsOwner = false
            });
            await db.SaveChangesAsync();
        }

        invite.Action = "auth.invite_accepted";
        await db.SaveChangesAsync();

        await signInManager.SignInAsync(user, isPersistent: false);
        return Ok(await BuildAuthResponse(user));
    }

    [HttpPost("mfa/enable")]
    [Authorize]
    public async Task<IActionResult> EnableMfa()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null) return Unauthorized();
        var user = await userManager.FindByIdAsync(userId);
        if (user == null) return Unauthorized();

        await userManager.ResetAuthenticatorKeyAsync(user);
        var key = await userManager.GetAuthenticatorKeyAsync(user);
        var email = user.Email ?? user.UserName ?? "user";
        var otpauth =
            $"otpauth://totp/YIDO:{Uri.EscapeDataString(email)}?secret={key}&issuer=YIDO&digits=6";

        var qrPng = qrCodes.GeneratePng(otpauth, pixelsPerModule: 5);
        return Ok(new
        {
            sharedKey = key,
            authenticatorUri = otpauth,
            qrCodeDataUrl = $"data:image/png;base64,{Convert.ToBase64String(qrPng)}"
        });
    }

    [HttpPost("mfa/verify")]
    [Authorize]
    public async Task<IActionResult> VerifyMfa([FromBody] MfaVerifyRequest request)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (userId == null) return Unauthorized();
        var user = await userManager.FindByIdAsync(userId);
        if (user == null) return Unauthorized();

        var valid = await userManager.VerifyTwoFactorTokenAsync(
            user, TokenOptions.DefaultAuthenticatorProvider, request.Code.Replace(" ", "").Replace("-", ""));
        if (!valid)
            return BadRequest(new ProblemDetails { Title = "Invalid MFA code." });

        await userManager.SetTwoFactorEnabledAsync(user, true);
        // This session just proved the second factor, so mark it (admins get their rights at once).
        await signInManager.SignInWithClaimsAsync(user, isPersistent: false, [MfaClaims.Claim()]);
        return Ok(await BuildAuthResponse(user, sessionHasMfa: true));
    }

    /// <param name="sessionHasMfa">Whether the session being issued passed 2FA; null = read it from the current cookie.</param>
    private async Task<AuthResponse> BuildAuthResponse(ApplicationUser user, bool? sessionHasMfa = null)
    {
        var hasMfa = sessionHasMfa ?? MfaClaims.HasMfa(User);
        var isAdminRole = await userManager.IsInRoleAsync(user, "Admin");
        var adminMfaRequired = isAdminRole && !hasMfa && configuration.GetValue("Security:RequireAdminMfa", true);

        var userTenant = await db.UserTenants
            .Include(ut => ut.Tenant)
            .Where(ut => ut.UserId == user.Id)
            .OrderByDescending(ut => ut.IsOwner)
            .ThenBy(ut => ut.JoinedAt)
            .FirstOrDefaultAsync();

        TenantInfo? tenantInfo = null;
        ImpersonationInfo? impersonation = null;
        if (tenantContext.IsImpersonating && tenantContext.TenantId is Guid impersonatedId)
        {
            // Show the customer's tenant in the dashboard while an admin is editing as them.
            var t = await db.Tenants.FirstOrDefaultAsync(x => x.Id == impersonatedId);
            if (t is not null)
            {
                tenantInfo = new TenantInfo(t.Id, t.Name, t.Slug, "Owner", true);
                impersonation = new ImpersonationInfo(t.Id, t.Name,
                    User.FindFirstValue(ImpersonationClaims.Reason), tenantContext.ImpersonationExpiresAt!.Value);
            }
        }
        else if (userTenant != null)
        {
            var role = await db.Roles.FindAsync(userTenant.RoleId);
            tenantInfo = new TenantInfo(
                userTenant.TenantId,
                userTenant.Tenant.Name,
                userTenant.Tenant.Slug,
                role?.Name ?? "Owner",
                userTenant.IsOwner
            );
        }

        return new AuthResponse(
            user.Id,
            user.Email!,
            user.FirstName,
            user.LastName,
            user.Locale,
            user.IsSystemAdmin,
            tenantInfo,
            user.EmailConfirmed,
            user.TwoFactorEnabled,
            adminMfaRequired,
            impersonation
        );
    }

    private static string? Clip(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim()[..Math.Min(value.Trim().Length, 100)];

    private static string GenerateSlug(string name)
    {
        var slug = name.ToLowerInvariant()
            .Replace(" & ", "-")
            .Replace("&", "-")
            .Replace(" ", "-");

        var cleaned = System.Text.RegularExpressions.Regex.Replace(slug, @"[^a-z0-9\-]", "");
        cleaned = System.Text.RegularExpressions.Regex.Replace(cleaned, @"-+", "-").Trim('-');

        if (string.IsNullOrEmpty(cleaned))
            cleaned = Guid.NewGuid().ToString("N")[..8];

        return cleaned + "-" + Guid.NewGuid().ToString("N")[..6];
    }
}

public record VerifyEmailRequest(string Email, string Token);
public record InviteUserRequest(string Email, string? Role);
public record AcceptInviteRequest(string Token, string Email, string? Password, string? FirstName, string? LastName, bool AcceptTerms = false);
public record MfaVerifyRequest(string Code);
public record ResendVerificationRequest(string Email);
