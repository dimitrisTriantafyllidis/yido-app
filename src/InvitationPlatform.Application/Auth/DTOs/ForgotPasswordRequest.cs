namespace InvitationPlatform.Application.Auth.DTOs;

public record ForgotPasswordRequest(string Email, string? TurnstileToken = null);
