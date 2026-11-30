using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Core.Infraestructure.Repositories;

public sealed class AuthUserRecord
{
    public Users User { get; init; } = new();
    public string PasswordHash { get; set; } = string.Empty;
    public DateTime? LockoutEnd { get; set; }
    public int AccessFailedCount { get; set; }
    public bool CompanyIsActive { get; set; }
}

public sealed record RefreshTokenRotation(string ResultCode, Guid? UserId);
