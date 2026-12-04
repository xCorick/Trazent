using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc.ModelBinding.Validation;
using Npgsql;
using System;
using System.Collections.Generic;
using System.Data;
using System.Net.NetworkInformation;
using System.Text;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Implementations.Repositories
{
    public class UsersRepository : IUsersRepository
    {
        NpgsqlConnection _connection = default!;
        NpgsqlTransaction? _transaction;

        public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
        {
            _connection = connection ?? throw new ArgumentNullException(nameof(connection));
            _transaction = transaction;
        }

        #region CreateUsersAsync
        public async Task<string> CreateUserAsync(Users user)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initialized.");

            const string sql = "create_user";

            await using var command = new NpgsqlCommand(sql, _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };

            command.Parameters.AddWithValue("p_company_id", user.Company.Id);
            command.Parameters.AddWithValue("p_full_name", user.FullName);
            command.Parameters.AddWithValue("p_role", (short)user.Role);
            command.Parameters.AddWithValue("p_email", user.Email);
            command.Parameters.AddWithValue("p_user_name", user.Username);
            command.Parameters.AddWithValue("p_password_hash", user.PasswordHash);
            command.Parameters.AddWithValue("p_security_stamp", user.SecurityStamp);
            command.Parameters.AddWithValue("p_concurrency_stamp", (object?)user.ConcurrencyStamp ?? DBNull.Value );
            command.Parameters.AddWithValue("p_phone_number",
                (object?)user.PhoneNumber ?? DBNull.Value);
            command.Parameters.AddWithValue("p_must_change_password", user.MustChangePassword);

            var result = await command.ExecuteScalarAsync();

            return Convert.ToString(result) ?? string.Empty;
        }
        #endregion
        #region GetUserById
        public async Task<Users?> GetUserById(Guid id, Guid? companyId = null)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not intitialized.");

            const string sql = "get_user_by_id";

            Users? user = null;

            await using var command = new NpgsqlCommand(sql, _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };

            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", (object?)companyId ?? DBNull.Value);
            
            await using var reader = await command.ExecuteReaderAsync();

            if (await reader.ReadAsync())
            {
                user = new Users
                {
                    Id = reader.GetGuid(reader.GetOrdinal("user_id")),
                    Company = new Companies { Id = reader.GetGuid(reader.GetOrdinal("company_id")) },
                    FullName = reader.GetString(reader.GetOrdinal("full_name")),
                    Role = (RoleTypeEnum)reader.GetInt16(reader.GetOrdinal("user_role")),
                    Status = (StatusTypeEnum)reader.GetInt16(reader.GetOrdinal("user_status")),
                    Username = reader.GetString(reader.GetOrdinal("user_name")),
                    Email = reader.GetString(reader.GetOrdinal("email")),
                    SecurityStamp = reader.GetString(reader.GetOrdinal("security_stamp")),
                    PhoneNumber = reader.IsDBNull(reader.GetOrdinal("phone_number"))
                        ? null
                        : reader.GetString(reader.GetOrdinal("phone_number")),
                    Specialty = reader.IsDBNull(reader.GetOrdinal("specialty"))
                        ? null
                        : reader.GetString(reader.GetOrdinal("specialty")),
                    IsActive = (StatusTypeEnum)reader.GetInt16(reader.GetOrdinal("user_status")) == StatusTypeEnum.ACTIVE,
                    CreatedAt = reader.GetDateTime(reader.GetOrdinal("created_at")),
                    LockoutEnd = reader.IsDBNull(reader.GetOrdinal("lockout_end"))
                        ? null
                        : reader.GetDateTime(reader.GetOrdinal("lockout_end")).ToString("O"),
                    UpdatedAt = reader.IsDBNull(reader.GetOrdinal("updated_at"))
                        ? null
                        : reader.GetDateTime(reader.GetOrdinal("updated_at"))
                };
            }
            return user;
        }
        #endregion
        #region GetUserByCompany
        public async Task<List<Users>> GetUsersByCompany(Guid companyId, RoleTypeEnum? role = null, StatusTypeEnum? status = null)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not intialized.");

            const string sql = "get_users_by_company";

            var data = new List<Users>();

            using var command = new NpgsqlCommand(sql, _connection)
            {
                CommandType = CommandType.StoredProcedure
            };

            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_role", role.HasValue ? (short)role.Value : DBNull.Value);
            command.Parameters.AddWithValue("p_status", status.HasValue ? (short)status.Value : DBNull.Value);

            await using var reader = await command.ExecuteReaderAsync();

            while (await reader.ReadAsync())
            {
                data.Add(new Users
                {
                    Id = reader.GetGuid(reader.GetOrdinal("user_id")),
                    Company = new Companies { Id = companyId },
                    FullName = reader.GetString(reader.GetOrdinal("full_name")),
                    Role = (RoleTypeEnum)reader.GetInt16(reader.GetOrdinal("user_role")),
                    Status = (StatusTypeEnum)reader.GetInt16(reader.GetOrdinal("user_status")),
                    IsActive = (StatusTypeEnum)reader.GetInt16(reader.GetOrdinal("user_status")) == StatusTypeEnum.ACTIVE,
                    Username = reader.GetString(reader.GetOrdinal("user_name")),
                    Email = reader.GetString(reader.GetOrdinal("email")),

                    PhoneNumber = reader.IsDBNull(reader.GetOrdinal("phone_number"))
                        ? null
                        : reader.GetString(reader.GetOrdinal("phone_number")),

                    Specialty = reader.IsDBNull(reader.GetOrdinal("specialty"))
                        ? null
                        : reader.GetString(reader.GetOrdinal("specialty")),

                    LockoutEnd = reader.IsDBNull(reader.GetOrdinal("lockout_end"))
                        ? null
                        : reader.GetDateTime(reader.GetOrdinal("lockout_end")).ToString("O"),

                    AccessFailedCount = reader.GetInt32(reader.GetOrdinal("access_failed_count")),
                    CreatedAt = reader.GetDateTime(reader.GetOrdinal("created_at")),

                    UpdatedAt = reader.IsDBNull(reader.GetOrdinal("updated_at"))
                        ? null
                        : reader.GetDateTime(reader.GetOrdinal("updated_at"))
                });
            }

            return data;
        }
        #endregion
        #region UpdateUserByIdAsync
        public async Task<bool> UpdateUserByIdAsync(Users user)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initializaed.");

            const string sql = "update_user_profile";

            using var command = new NpgsqlCommand(sql, _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };

            command.Parameters.AddWithValue("p_id", user.Id);
            command.Parameters.AddWithValue("p_company_id", user.Company.Id);
            command.Parameters.AddWithValue("p_full_name", user.FullName);
            command.Parameters.AddWithValue("p_email", user.Email);
            command.Parameters.AddWithValue("p_user_name", user.Username);
            command.Parameters.AddWithValue("p_role", (short)user.Role);
            command.Parameters.AddWithValue("p_status", (short)user.Status);
            command.Parameters.AddWithValue("p_phone_number", (object?)user.PhoneNumber ?? DBNull.Value);
            command.Parameters.AddWithValue("p_specialty", (object?)user.Specialty ?? DBNull.Value);

            var result = await command.ExecuteScalarAsync();
            return result is not null and not DBNull;
        }
        #endregion
        #region ChangeIsActiveAsync
        public async Task<bool> ChangeIsActiveAsync(Guid userId, Guid companyId, StatusTypeEnum status)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initialized.");

            const string sql = "change_user_status";

            await using var command = new NpgsqlCommand(sql, _connection, _transaction)
            {
                CommandType = CommandType.Text
            };

            command.Parameters.AddWithValue("p_id", userId);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_status", (StatusTypeEnum)(short)status);


            var result = await command.ExecuteScalarAsync();

            return Convert.ToInt16(result) == (short)status;
        }
        #endregion
        #region ResetPasswordAsync
        /// <summary>
        /// Saves a new temporary password (must_change_password = true), unlocks the account and revokes
        /// every refresh token. Returns false when the user doesn't exist in the company.
        /// </summary>
        public async Task<bool> ResetPasswordAsync(Guid userId, Guid companyId, string passwordHash, string securityStamp)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initialized.");

            await using var command = new NpgsqlCommand("reset_user_password", _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };

            command.Parameters.AddWithValue("p_id", userId);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_password_hash", passwordHash);
            command.Parameters.AddWithValue("p_security_stamp", securityStamp);

            return await command.ExecuteScalarAsync() is true;
        }
        #endregion
    }
}
