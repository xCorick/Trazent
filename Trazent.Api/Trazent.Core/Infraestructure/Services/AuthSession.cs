using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Core.Infraestructure.Services;

public sealed class AuthSession
{
    public string AccessToken { get; init; } = string.Empty;
    public string RefreshToken { get; init; } = string.Empty;
    public bool MustChangePassword { get; init; }
    public Users User { get; init; } = new();
}
