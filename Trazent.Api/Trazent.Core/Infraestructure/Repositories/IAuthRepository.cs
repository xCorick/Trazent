namespace Trazent.Core.Infraestructure.Repositories;

public interface IAuthRepository : IRepositoryBase
{
    Task<AuthUserRecord?> GetUserForLoginAsync(string email);
    Task<AuthUserRecord?> GetUserByIdAsync(Guid id, Guid? companyId = null);
    Task<string?> GetPasswordHashAsync(Guid id, Guid companyId);
    Task RegisterFailedLoginAsync(Guid id, int maxAttempts, int lockoutMinutes);
    Task ResetLoginFailuresAsync(Guid id);
    Task<Guid> CreateRefreshTokenAsync(Guid userId, string tokenHash, DateTimeOffset expiresAt);
    Task<RefreshTokenRotation> RotateRefreshTokenAsync(string tokenHash, string newTokenHash, DateTimeOffset newExpiresAt);
    Task<bool> RevokeRefreshTokenAsync(string tokenHash);
    Task<int> RevokeUserRefreshTokensAsync(Guid userId);
    Task<bool> ChangePasswordAsync(Guid id, Guid companyId, string passwordHash, string securityStamp);
}
