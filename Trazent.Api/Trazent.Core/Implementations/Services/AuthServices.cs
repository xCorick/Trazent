using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Implementations.Services;

public sealed class AuthServices : IAuthServices
{
    private readonly IAppDbContext _dbContext;
    private readonly IAuthRepository _repository;
    private readonly ITenantContext _tenant;
    private readonly AuthSettings _settings;
    private readonly PasswordHasher<Users> _passwordHasher = new();

    public AuthServices(
        IAppDbContext dbContext,
        IAuthRepository repository,
        ITenantContext tenant,
        IOptions<AuthSettings> settings)
    {
        _dbContext = dbContext;
        _repository = repository;
        _tenant = tenant;
        _settings = settings.Value;
    }

    public async Task<IResult<AuthSession>> LoginAsync(string email, string password, string companyCode)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password))
            return Failure<AuthSession>(ErrorCodes.BadUserInput);

        if (string.IsNullOrWhiteSpace(companyCode)
            || !string.Equals(companyCode.Trim(), _tenant.CompanyCode, StringComparison.Ordinal))
            return Failure<AuthSession>(ErrorCodes.BadUserInput);

        var repository = await GetRepositoryAsync();

        var authUser = await repository.GetUserForLoginAsync(email.Trim());

        if (authUser is null)
            return InvalidCredentials();

        var now = DateTimeOffset.UtcNow;

        if (authUser.LockoutEnd > now.UtcDateTime)
            return InvalidCredentials(); 

        if (authUser.User.Status != StatusTypeEnum.ACTIVE || !authUser.CompanyIsActive)
            return InvalidCredentials();

        var verification = _passwordHasher.VerifyHashedPassword(authUser.User, authUser.PasswordHash, password);
        
        if (verification == PasswordVerificationResult.Failed)
        {
            await repository.RegisterFailedLoginAsync(
                authUser.User.Id,
                _settings.MaxFailedAttempts,
                _settings.LockoutMinutes);

            return InvalidCredentials();
        }

        var refreshToken = CreateRefreshToken();
        var refreshTokenHash = HashRefreshToken(refreshToken);
        var refreshTokenExpiresAt = now.AddDays(_settings.RefreshTokenDays);

        await _dbContext.ExecuteInTransactionAsync(async () =>
        {
            _repository.SetConnection(_dbContext.Connection, _dbContext.Transaction);
            await _repository.ResetLoginFailuresAsync(authUser.User.Id);
            await _repository.CreateRefreshTokenAsync(authUser.User.Id, refreshTokenHash, refreshTokenExpiresAt);
        });

        return Result.Success(CreateSession(authUser.User, refreshToken, refreshTokenHash, now));
    }

    public async Task<IResult<AuthSession>> RefreshAsync(string refreshToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
            return Failure<AuthSession>(ErrorCodes.BadUserInput);

        var now = DateTimeOffset.UtcNow;
        var newRefreshToken = CreateRefreshToken();
        var newRefreshTokenHash = HashRefreshToken(newRefreshToken);
        var newRefreshTokenExpiresAt = now.AddDays(_settings.RefreshTokenDays);

        RefreshTokenRotation? rotation = null;
        AuthUserRecord? authUser = null;

        await GetRepositoryAsync();

        await _dbContext.ExecuteInTransactionAsync(async () =>
        {
            _repository.SetConnection(_dbContext.Connection, _dbContext.Transaction);

            rotation = await _repository.RotateRefreshTokenAsync(
                HashRefreshToken(refreshToken),
                newRefreshTokenHash,
                newRefreshTokenExpiresAt);

            if (rotation.ResultCode == "OK" && rotation.UserId is Guid userId)
            {
                authUser = await _repository.GetUserByIdAsync(userId);

                if (authUser is null || !authUser.CompanyIsActive
                    || authUser.User.Status != StatusTypeEnum.ACTIVE)
                    throw new InvalidOperationException("Rotated refresh token belongs to an inactive user.");
            }
        });

        if (rotation?.ResultCode != "OK" || authUser is null)
            return Failure<AuthSession>(ErrorCodes.Unauthenticated);

        return Result.Success(CreateSession(authUser.User, newRefreshToken, newRefreshTokenHash, now));
    }

    public async Task<IResult<bool>> LogoutAsync(string? refreshTokenHash, bool mustChangePassword)
    {
        if (mustChangePassword)
            return Failure<bool>(ErrorCodes.Forbidden);

        if (string.IsNullOrWhiteSpace(refreshTokenHash))
            return Failure<bool>(ErrorCodes.Unauthenticated);

        var repository = await GetRepositoryAsync();
        return Result.Success(await repository.RevokeRefreshTokenAsync(refreshTokenHash));
    }

    public async Task<IResult<bool>> LogoutAllAsync(Guid userId, bool mustChangePassword)
    {
        if (mustChangePassword)
            return Failure<bool>(ErrorCodes.Forbidden);

        if (userId == Guid.Empty)
            return Failure<bool>(ErrorCodes.Unauthenticated);

        var repository = await GetRepositoryAsync();
        var revokedCount = await repository.RevokeUserRefreshTokensAsync(userId);
        return Result.Success(revokedCount > 0);
    }

    public async Task<IResult<bool>> ChangePasswordAsync(Guid userId, Guid companyId, string currentPassword, string newPassword)
    {
        if (userId == Guid.Empty || companyId == Guid.Empty)
            return Failure<bool>(ErrorCodes.Unauthenticated);

        if (string.IsNullOrEmpty(currentPassword) || string.IsNullOrEmpty(newPassword))
            return Failure<bool>(ErrorCodes.BadUserInput);

        if (newPassword.Length < 8)
            return Failure<bool>(ErrorCodes.BadUserInput);

        var repository = await GetRepositoryAsync();

        var authUser = await repository.GetUserByIdAsync(userId, companyId);

        if (authUser is null)
            return Failure<bool>(ErrorCodes.NotFound);

        if (!authUser.CompanyIsActive || authUser.User.Status != StatusTypeEnum.ACTIVE)
            return Failure<bool>(ErrorCodes.Unauthenticated);

        var currentHash = await repository.GetPasswordHashAsync(userId, companyId);
        if (currentHash is null
            || _passwordHasher.VerifyHashedPassword(authUser.User, currentHash, currentPassword)
                == PasswordVerificationResult.Failed)
            return Failure<bool>(ErrorCodes.BadUserInput);

        var newPasswordHash = _passwordHasher.HashPassword(authUser.User, newPassword);
        var securityStamp = Guid.NewGuid().ToString("N");
        var changed = false;
        await _dbContext.ExecuteInTransactionAsync(async () =>
        {
            _repository.SetConnection(_dbContext.Connection, _dbContext.Transaction);
            changed = await _repository.ChangePasswordAsync(userId, companyId, newPasswordHash, securityStamp);
        });

        return changed
            ? Result.Success(true)
            : Failure<bool>(ErrorCodes.NotFound);
    }

    private async Task<IAuthRepository> GetRepositoryAsync()
    {
        await _dbContext.EnsureConnectionAsync();
        _repository.SetConnection(_dbContext.Connection, _dbContext.Transaction);
        return _repository;
    }

    private AuthSession CreateSession(Users user, string refreshToken, string refreshTokenHash, DateTimeOffset now)
    {
        var userId = user.Id.ToString();
        var role = ((short)user.Role).ToString();

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, userId),
            new Claim("user_id", userId),
            new Claim("company_id", user.Company.Id.ToString()),
            new Claim(TenantClaimTypes.CompanyCode, _tenant.CompanyCode
                ?? throw new InvalidOperationException("No company resolved for this request.")),
            new Claim("role", role),
            new Claim(ClaimTypes.Role, role),
            new Claim(ClaimTypes.NameIdentifier, userId),
            new Claim(ClaimTypes.Name, user.FullName),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim("must_change_password", user.MustChangePassword.ToString()),
            new Claim("refresh_token_hash", refreshTokenHash)
        };

        var signingCredentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_settings.SigningKey)),
            SecurityAlgorithms.HmacSha256);

        var expiresAt = now.AddMinutes(_settings.AccessTokenMinutes);

        var token = new JwtSecurityToken(
            issuer: _settings.Issuer,
            audience: _settings.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: signingCredentials);

        return new AuthSession
        {
            AccessToken = new JwtSecurityTokenHandler().WriteToken(token),
            RefreshToken = refreshToken,
            MustChangePassword = user.MustChangePassword,
            User = user
        };
    }

    private static string CreateRefreshToken()
    {
        var tokenBytes = RandomNumberGenerator.GetBytes(64);
        return Convert.ToBase64String(tokenBytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    private static string HashRefreshToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static IResult<AuthSession> InvalidCredentials() =>
        Failure<AuthSession>(ErrorCodes.Unauthenticated);

    private static IResult<T> Failure<T>(string code) =>
        Result.Failed<T>(new Error(code, code));
}
