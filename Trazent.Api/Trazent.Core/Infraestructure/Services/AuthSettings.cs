namespace Trazent.Core.Infraestructure.Services;

public sealed class AuthSettings
{
    public string SigningKey { get; set; } = string.Empty;
    public string Issuer { get; set; } = "Trazent";
    public string Audience { get; set; } = "Trazent.Clients";
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 30;
    public int MaxFailedAttempts { get; set; } = 5;
    public int LockoutMinutes { get; set; } = 15;
}
