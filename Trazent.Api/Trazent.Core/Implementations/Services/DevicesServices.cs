using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;
using Trazent.Infraestructure.Models.Exceptions;

namespace Trazent.Core.Implementations.Services;

public sealed class DevicesServices : IDevicesServices
{
    private const int MaxTokenLength = 255;
    private static readonly string[] TokenPrefixes = ["ExponentPushToken[", "ExpoPushToken["];

    private readonly IAppDbContext _dbContext;
    private readonly ICoreUnitRepositories _repositories;

    public DevicesServices(IAppDbContext dbContext, ICoreUnitRepositories repositories)
    {
        _dbContext = dbContext;
        _repositories = repositories;
    }

    #region RegisterTokenAsync
    /// <summary>Saves the phone's Expo push token for the user (reassigns it if another user had it).</summary>
    public async Task<IResult<bool>> RegisterTokenAsync(Guid userId, string token, PlatformTypeEnum platform)
    {
        token = token?.Trim() ?? string.Empty;
        if (!IsExpoToken(token))
            return Failure(ErrorCodes.BadUserInput, "Invalid Expo push token.");
        if (!Enum.IsDefined(platform))
            return Failure(ErrorCodes.BadUserInput, "Invalid platform.");

        try
        {
            await _dbContext.EnsureConnectionAsync();
            await _dbContext.ExecuteInTransactionAsync(async () =>
            {
                _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                await _repositories.DevicesRepository.RegisterDeviceTokenAsync(userId, token, platform);
            });
            return Result.Success(true);
        }
        catch (ApiException ex) { return Result.Failed<bool>(ex.ToError()); }
    }
    #endregion

    #region UnregisterTokenAsync
    /// <summary>
    /// Deletes the token only if it belongs to the user. Returns false when there was nothing to delete,
    /// so the app can call it on every logout without checking first.
    /// </summary>
    public async Task<IResult<bool>> UnregisterTokenAsync(Guid userId, string token)
    {
        token = token?.Trim() ?? string.Empty;
        if (token.Length is 0 or > MaxTokenLength)
            return Failure(ErrorCodes.BadUserInput, "Invalid Expo push token.");

        try
        {
            await _dbContext.EnsureConnectionAsync();
            var deleted = false;
            await _dbContext.ExecuteInTransactionAsync(async () =>
            {
                _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                deleted = await _repositories.DevicesRepository.DeleteDeviceTokenAsync(token, userId);
            });
            return Result.Success(deleted);
        }
        catch (ApiException ex) { return Result.Failed<bool>(ex.ToError()); }
    }
    #endregion

    private static bool IsExpoToken(string token) =>
        token.Length <= MaxTokenLength
        && token.EndsWith(']')
        && TokenPrefixes.Any(prefix => token.StartsWith(prefix, StringComparison.Ordinal) && token.Length > prefix.Length + 1);

    private static IResult<bool> Failure(string code, string message) =>
        Result.Failed<bool>(new Error(code, message));
}
