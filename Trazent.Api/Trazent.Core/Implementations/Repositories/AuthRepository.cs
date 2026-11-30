using System.Data;
using System.Globalization;
using Npgsql;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Implementations.Repositories;

public sealed class AuthRepository : IAuthRepository
{
    private NpgsqlConnection _connection = default!;
    private NpgsqlTransaction? _transaction;

    public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
    {
        _connection = connection ?? throw new ArgumentNullException(nameof(connection));
        _transaction = transaction;
    }

    public async Task<AuthUserRecord?> GetUserForLoginAsync(string email)
    {
        EnsureConnection();

        Guid userId;
        Guid companyId;
        string passwordHash;
        DateTime? lockoutEnd;
        int accessFailedCount;
        bool companyIsActive;

        await using (var command = CreateCommand("get_user_for_login"))
        {
            command.Parameters.AddWithValue("p_email", email);
            await using var reader = await command.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                return null;

            userId = reader.GetGuid(reader.GetOrdinal("user_id"));
            companyId = reader.GetGuid(reader.GetOrdinal("company_id"));
            passwordHash = reader.GetString(reader.GetOrdinal("password_hash"));
            lockoutEnd = ReadNullableDateTime(reader, "lockout_end");
            accessFailedCount = reader.GetInt32(reader.GetOrdinal("access_failed_count"));
            companyIsActive = reader.GetBoolean(reader.GetOrdinal("company_is_active"));
        }

        var user = await GetUserByIdAsync(userId, companyId);
        if (user is null)
            return null;

        user.PasswordHash = passwordHash;
        user.LockoutEnd = lockoutEnd;
        user.AccessFailedCount = accessFailedCount;
        user.CompanyIsActive = companyIsActive;
        return user;
    }

    public async Task<AuthUserRecord?> GetUserByIdAsync(Guid id, Guid? companyId = null)
    {
        EnsureConnection();

        Users user;
        bool companyIsActive;
        await using (var command = CreateCommand("get_user_by_id"))
        {
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", (object?)companyId ?? DBNull.Value);
            await using var reader = await command.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                return null;

            companyIsActive = reader.GetBoolean(reader.GetOrdinal("company_is_active"));
            var status = (StatusTypeEnum)reader.GetInt16(reader.GetOrdinal("user_status"));
            user = new Users
            {
                Id = reader.GetGuid(reader.GetOrdinal("user_id")),
                Company = new Companies
                {
                    Id = reader.GetGuid(reader.GetOrdinal("company_id")),
                    Name = reader.GetString(reader.GetOrdinal("company_name")),
                    IsActive = companyIsActive
                },
                FullName = reader.GetString(reader.GetOrdinal("full_name")),
                Role = (RoleTypeEnum)reader.GetInt16(reader.GetOrdinal("user_role")),
                Status = status,
                IsActive = status == StatusTypeEnum.ACTIVE && companyIsActive,
                Username = reader.GetString(reader.GetOrdinal("user_name")),
                Email = reader.GetString(reader.GetOrdinal("email")),
                PhoneNumber = ReadNullableString(reader, "phone_number"),
                SecurityStamp = reader.GetString(reader.GetOrdinal("security_stamp")),
                MustChangePassword = reader.GetBoolean(reader.GetOrdinal("must_change_password")),
                LockoutEnd = ReadNullableDateTime(reader, "lockout_end")?.ToString("O", CultureInfo.InvariantCulture),
                CreatedAt = reader.GetDateTime(reader.GetOrdinal("created_at")),
                UpdatedAt = ReadNullableDateTime(reader, "updated_at")
            };
        }

        if (user.Role == RoleTypeEnum.CONTRACTOR)
            user.Specialty = await GetContractorSpecialtyAsync(user.Id);

        return new AuthUserRecord
        {
            User = user,
            CompanyIsActive = companyIsActive
        };
    }

    public async Task<string?> GetPasswordHashAsync(Guid id, Guid companyId)
    {
        EnsureConnection();
        await using var command = CreateCommand("get_password_hash");
        command.Parameters.AddWithValue("p_id", id);
        command.Parameters.AddWithValue("p_company_id", companyId);
        var result = await command.ExecuteScalarAsync();
        return result is null or DBNull ? null : Convert.ToString(result, CultureInfo.InvariantCulture);
    }

    public async Task RegisterFailedLoginAsync(Guid id, int maxAttempts, int lockoutMinutes)
    {
        EnsureConnection();
        await using var command = CreateCommand("register_failed_login");
        command.Parameters.AddWithValue("p_id", id);
        command.Parameters.AddWithValue("p_max_failed_attempts", maxAttempts);
        command.Parameters.AddWithValue("p_lockout_minutes", lockoutMinutes);
        await command.ExecuteNonQueryAsync();
    }

    public async Task ResetLoginFailuresAsync(Guid id)
    {
        EnsureConnection();
        await using var command = CreateCommand("reset_login_failures");
        command.Parameters.AddWithValue("p_id", id);
        await command.ExecuteNonQueryAsync();
    }

    public async Task<Guid> CreateRefreshTokenAsync(Guid userId, string tokenHash, DateTimeOffset expiresAt)
    {
        EnsureConnection();
        await using var command = CreateCommand("create_refresh_token");
        command.Parameters.AddWithValue("p_user_id", userId);
        command.Parameters.AddWithValue("p_token_hash", tokenHash);
        command.Parameters.AddWithValue("p_expires_at", expiresAt);
        var result = await command.ExecuteScalarAsync();
        return result is Guid id
            ? id
            : throw new InvalidOperationException("The database did not return a refresh-token id.");
    }

    public async Task<RefreshTokenRotation> RotateRefreshTokenAsync(
        string tokenHash,
        string newTokenHash,
        DateTimeOffset newExpiresAt)
    {
        EnsureConnection();
        await using var command = CreateCommand("rotate_refresh_token");
        command.Parameters.AddWithValue("p_token_hash", tokenHash);
        command.Parameters.AddWithValue("p_new_token_hash", newTokenHash);
        command.Parameters.AddWithValue("p_new_expires_at", newExpiresAt);

        await using var reader = await command.ExecuteReaderAsync();
        if (!await reader.ReadAsync())
            throw new InvalidOperationException("The database returned no refresh-token rotation result.");

        return new RefreshTokenRotation(
            reader.GetString(reader.GetOrdinal("result_code")),
            reader.IsDBNull(reader.GetOrdinal("owner_user_id"))
                ? null
                : reader.GetGuid(reader.GetOrdinal("owner_user_id")));
    }

    public async Task<bool> RevokeRefreshTokenAsync(string tokenHash)
    {
        EnsureConnection();
        await using var command = CreateCommand("revoke_refresh_token");
        command.Parameters.AddWithValue("p_token_hash", tokenHash);
        var result = await command.ExecuteScalarAsync();
        return result is not null and not DBNull && Convert.ToBoolean(result, CultureInfo.InvariantCulture);
    }

    public async Task<int> RevokeUserRefreshTokensAsync(Guid userId)
    {
        EnsureConnection();
        await using var command = CreateCommand("revoke_user_refresh_tokens");
        command.Parameters.AddWithValue("p_id", userId);
        var result = await command.ExecuteScalarAsync();
        return result is null or DBNull ? 0 : Convert.ToInt32(result, CultureInfo.InvariantCulture);
    }

    public async Task<bool> ChangePasswordAsync(Guid id, Guid companyId, string passwordHash, string securityStamp)
    {
        EnsureConnection();
        await using var command = CreateCommand("change_user_password");
        command.Parameters.AddWithValue("p_id", id);
        command.Parameters.AddWithValue("p_password_hash", passwordHash);
        command.Parameters.AddWithValue("p_security_stamp", securityStamp);
        command.Parameters.AddWithValue("p_company_id", companyId);
        var result = await command.ExecuteScalarAsync();
        return result is not null and not DBNull && Convert.ToBoolean(result, CultureInfo.InvariantCulture);
    }

    private async Task<string?> GetContractorSpecialtyAsync(Guid userId)
    {
        const string sql = """
            SELECT specialty
            FROM public.contractors
            WHERE user_id = @user_id
            """;

        await using var command = new NpgsqlCommand(sql, _connection, _transaction);
        command.Parameters.AddWithValue("user_id", userId);
        var result = await command.ExecuteScalarAsync();
        return result is null or DBNull ? null : Convert.ToString(result, CultureInfo.InvariantCulture);
    }

    private NpgsqlCommand CreateCommand(string functionName) =>
        new(functionName, _connection, _transaction)
        {
            CommandType = CommandType.StoredProcedure
        };

    private void EnsureConnection()
    {
        if (_connection is null)
            throw new InvalidOperationException("Connection not initialized.");
    }

    private static DateTime? ReadNullableDateTime(NpgsqlDataReader reader, string name)
    {
        var ordinal = reader.GetOrdinal(name);
        return reader.IsDBNull(ordinal) ? null : reader.GetDateTime(ordinal);
    }

    private static string? ReadNullableString(NpgsqlDataReader reader, string name)
    {
        var ordinal = reader.GetOrdinal(name);
        return reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);
    }
}
