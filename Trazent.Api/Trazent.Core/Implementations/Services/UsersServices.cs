using Microsoft.AspNetCore.Identity;
using Npgsql;
using System.Security.Cryptography;
using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Common.Extensions;
using Trazent.Infraestructure.Models;
using Trazent.Infraestructure.Models.Exceptions;

namespace Trazent.Core.Implementations.Services
{
    public class UsersServices : IUsersServices
    {
        private readonly IAppDbContext _dbContext;
        private readonly ICoreUnitRepositories _coreUnitRepositories;
        private readonly IRealtimeNotifier _realtime;
        private readonly PasswordHasher<Users> _passwordHasher = new();
        public UsersServices(
            IAppDbContext dbContext, ICoreUnitRepositories coreUnitRepositories, IRealtimeNotifier realtime)
        {
            _dbContext = dbContext;
            _coreUnitRepositories = coreUnitRepositories;
            _realtime = realtime;
        }

        #region CreateUserAsync
        public async Task<IResult<UserCreationResult>> CreateUserAsync(Users user)
        {
            if (user.Company is null || user.Company.Id == Guid.Empty
                || string.IsNullOrWhiteSpace(user.FullName)
                || string.IsNullOrWhiteSpace(user.Email)
                || string.IsNullOrWhiteSpace(user.Username)
                || !Enum.IsDefined(user.Role))
                return Failure<UserCreationResult>(ErrorCodes.BadUserInput);

            var temporaryPassword = GenerateTemporaryPassword();
            user.PasswordHash = _passwordHasher.HashPassword(user, temporaryPassword);
            user.SecurityStamp = Guid.NewGuid().ToString("N");
            user.ConcurrencyStamp = Guid.NewGuid().ToString("N");
            user.MustChangePassword = true;
            user.Status = StatusTypeEnum.ACTIVE;
            user.IsActive = true;

            try
            {
                await _dbContext.EnsureConnectionAsync();

                _coreUnitRepositories.SetConnection(
                    _dbContext.Connection,
                    _dbContext.Transaction);

                await _dbContext.ExecuteInTransactionAsync(async () =>
                {
                    _coreUnitRepositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);

                    if (user.Role == RoleTypeEnum.CONTRACTOR)
                    {
                        var contractor = await _coreUnitRepositories.ContractorsRepository.CreateContractorAsync(
                            new Contractors
                            {
                                User = user,
                                Company = user.Company,
                                Phone = user.PhoneNumber,
                                Speciality = user.Specialty
                            },
                            user.PasswordHash,
                            user.SecurityStamp,
                            user.ConcurrencyStamp,
                            user.MustChangePassword);

                        if (contractor?.User is null)
                            throw new InvalidOperationException("The database did not return the created contractor.");

                        user.Id = contractor.User.Id;
                        user.CreatedAt = contractor.CreatedAt;
                    }
                    else
                    {
                        var newId = await _coreUnitRepositories.UsersRepository.CreateUserAsync(user);
                        if (!Guid.TryParse(newId, out var id))
                            throw new InvalidOperationException("The database did not return the created user id.");

                        user.Id = id;
                        user.CreatedAt = DateTime.UtcNow;
                    }
                });

                // Covers contractors.create too, which creates the user through this method.
                await _realtime.ToStaffAsync(new RealtimeEvent(RealtimeEntities.User, RealtimeActions.Created, user.Id));

                return Result.Success(new UserCreationResult
                {
                    User = user,
                    TemporaryPassword = temporaryPassword
                });
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Failure<UserCreationResult>(ErrorCodes.Conflict);
            }
            catch (ApiException ex)
            {
                return Result.Failed<UserCreationResult>(ex.ToError());
            }
        }

        private static string GenerateTemporaryPassword()
        {
            const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_";
            return string.Create(24, alphabet, static (password, chars) =>
            {
                for (var index = 0; index < password.Length; index++)
                    password[index] = chars[RandomNumberGenerator.GetInt32(chars.Length)];
            });
        }

        private static IResult<T> Failure<T>(string code) =>
            Result.Failed<T>(new Error(code, code));
        #endregion
        #region GetUserById
        public async Task<IResult<Users>> GetUserById(Guid id, Guid? companyId = null)
        {
            try
            {
                await _dbContext.EnsureConnectionAsync();

                _coreUnitRepositories.SetConnection(
                    _dbContext.Connection,
                    _dbContext.Transaction);

                return await _coreUnitRepositories.UsersRepository
                    .GetUserById(id, companyId)
                    .MapAsync(Result.Success);
            }
            catch (ApiException ex)
            {
                return Result.Failed<Users>(ex.ToError());
            }
        }
        #endregion
        #region GetUsersByCompany
        public async Task<IResult<List<Users>>> GetUsersByCompany(
            Guid companyId,
            RoleTypeEnum? role = null,
            StatusTypeEnum? status = null)
        {
            try
            {
                await _dbContext.EnsureConnectionAsync();

                _coreUnitRepositories.SetConnection(
                    _dbContext.Connection,
                    _dbContext.Transaction);

                return await _coreUnitRepositories.UsersRepository
                    .GetUsersByCompany(companyId, role, status)
                    .MapAsync(Result.Success);
            }
            catch (ApiException ex)
            {
                return Result.Failed<List<Users>>(ex.ToError());
            }
        }
        #endregion
        #region UpdateUserByIdAsync
        public async Task<IResult<Users>> UpdateUserByIdAsync(Users user)
        {
            try
            {
                await _dbContext.EnsureConnectionAsync();

                _coreUnitRepositories.SetConnection(
                    _dbContext.Connection,
                    _dbContext.Transaction);

                var updated = false;
                await _dbContext.ExecuteInTransactionAsync(async () => 
                {
                    _coreUnitRepositories.SetConnection(
                        _dbContext.Connection,
                        _dbContext.Transaction);

                    updated = await _coreUnitRepositories.UsersRepository
                        .UpdateUserByIdAsync(user);
                });

                if (!updated)
                    return Failure<Users>(ErrorCodes.NotFound);

                await _realtime.ToStaffAsync(new RealtimeEvent(RealtimeEntities.User, RealtimeActions.Updated, user.Id));
                return Result.Success(user);
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Failure<Users>(ErrorCodes.Conflict);
            }
            catch (ApiException ex)
            {
                return Result.Failed<Users>(ex.ToError());
            }
        }
        #endregion
        #region ChangeIsActiveAsync
        public async Task<IResult<Users>> ChangeIsActiveAsync(Guid userId, Guid companyId, StatusTypeEnum status)
        {
            try
            {
                await _dbContext.EnsureConnectionAsync();

                _coreUnitRepositories.SetConnection(
                    _dbContext.Connection,
                    _dbContext.Transaction);

                Users? user = await _coreUnitRepositories.UsersRepository
                    .GetUserById(userId, companyId);

                if (user is null)
                    throw new ApiException(ErrorCodes.NotFound);

                var updated = false;
                await _dbContext.ExecuteInTransactionAsync(async () =>
                {
                    _coreUnitRepositories.SetConnection(
                        _dbContext.Connection,
                        _dbContext.Transaction);

                    updated = await _coreUnitRepositories.UsersRepository
                        .ChangeIsActiveAsync(userId, companyId, status);
                });

                if (!updated)
                    throw new ApiException(ErrorCodes.NotFound);

                user.Status = status;
                user.IsActive = status == StatusTypeEnum.ACTIVE;

                return Result.Success(user);
            }
            catch (ApiException ex)
            {
                return Result.Failed<Users>(ex.ToError());
            }
        }
        #endregion
        #region ResetPasswordAsync
        /// <summary>
        /// Gives the user a new temporary password, returned only in this response. As with a new account,
        /// the user must change it on the next login (D-17, D-25). The database also unlocks the account
        /// and closes every open session.
        /// </summary>
        public async Task<IResult<UserCreationResult>> ResetPasswordAsync(Guid userId, Guid companyId, Guid resetById)
        {
            if (userId == Guid.Empty)
                return Result.Failed<UserCreationResult>(new Error(ErrorCodes.BadUserInput, "Invalid user identifier."));
            if (userId == resetById)
                return Result.Failed<UserCreationResult>(new Error(ErrorCodes.BadUserInput,
                    "Use auth.changePassword to change your own password."));

            try
            {
                await _dbContext.EnsureConnectionAsync();
                _coreUnitRepositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);

                var user = await _coreUnitRepositories.UsersRepository.GetUserById(userId, companyId);
                if (user is null)
                    return Result.Failed<UserCreationResult>(new Error(ErrorCodes.NotFound, "User not found."));

                var temporaryPassword = GenerateTemporaryPassword();
                var passwordHash = _passwordHasher.HashPassword(user, temporaryPassword);
                var securityStamp = Guid.NewGuid().ToString("N");

                var reset = false;
                await _dbContext.ExecuteInTransactionAsync(async () =>
                {
                    _coreUnitRepositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                    reset = await _coreUnitRepositories.UsersRepository
                        .ResetPasswordAsync(userId, companyId, passwordHash, securityStamp);
                });

                if (!reset)
                    return Result.Failed<UserCreationResult>(new Error(ErrorCodes.NotFound, "User not found."));

                user.MustChangePassword = true;
                await _realtime.ToStaffAsync(new RealtimeEvent(RealtimeEntities.User, RealtimeActions.Updated, userId));

                return Result.Success(new UserCreationResult
                {
                    User = user,
                    TemporaryPassword = temporaryPassword
                });
            }
            catch (ApiException ex)
            {
                return Result.Failed<UserCreationResult>(ex.ToError());
            }
        }
        #endregion
    }
}