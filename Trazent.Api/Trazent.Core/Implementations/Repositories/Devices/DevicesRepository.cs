using System.Data;
using Npgsql;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Implementations.Repositories.Devices
{
    public class DevicesRepository : IDevicesRepository
    {
        NpgsqlConnection _connection = default!;
        NpgsqlTransaction? _transaction;

        public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
        {
            _connection = connection ?? throw new ArgumentNullException(nameof(connection));
            _transaction = transaction;
        }

        #region RegisterDeviceTokenAsync
        public async Task<Guid> RegisterDeviceTokenAsync(Guid userId, string token, PlatformTypeEnum platform)
        {
            await using var command = CreateCommand("register_device_token");
            command.Parameters.AddWithValue("p_user_id", userId);
            command.Parameters.AddWithValue("p_token", token);
            command.Parameters.AddWithValue("p_platform", (short)platform);
            return (Guid)(await command.ExecuteScalarAsync())!;
        }
        #endregion

        #region DeleteDeviceTokenAsync
        public async Task<bool> DeleteDeviceTokenAsync(string token, Guid? userId = null)
        {
            await using var command = CreateCommand("delete_device_token");
            command.Parameters.AddWithValue("p_token", token);
            command.Parameters.AddWithValue("p_user_id", (object?)userId ?? DBNull.Value);
            return await command.ExecuteScalarAsync() is true;
        }
        #endregion

        #region GetDeviceTokensByUserAsync
        public async Task<List<string>> GetDeviceTokensByUserAsync(Guid userId)
        {
            await using var command = CreateCommand("get_device_tokens_by_user");
            command.Parameters.AddWithValue("p_id", userId);

            var tokens = new List<string>();
            await using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync())
                tokens.Add(reader.GetString(reader.GetOrdinal("token")));
            return tokens;
        }
        #endregion

        private NpgsqlCommand CreateCommand(string functionName)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initialized.");

            return new NpgsqlCommand(functionName, _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };
        }
    }
}
