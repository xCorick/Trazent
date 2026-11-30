using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services;

public interface IAuthServices
{
    Task<IResult<AuthSession>> LoginAsync(string email, string password, string companyCode);
    Task<IResult<AuthSession>> RefreshAsync(string refreshToken);
    Task<IResult<bool>> LogoutAsync(string? refreshTokenHash, bool mustChangePassword);
    Task<IResult<bool>> LogoutAllAsync(Guid userId, bool mustChangePassword);
    Task<IResult<bool>> ChangePasswordAsync(Guid userId, Guid companyId, string currentPassword, string newPassword);
}
