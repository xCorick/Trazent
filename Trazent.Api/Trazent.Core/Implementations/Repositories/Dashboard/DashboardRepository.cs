using System.Data;
using Npgsql;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Core.Infraestructure.Services;

namespace Trazent.Core.Implementations.Repositories.Dashboard
{
    public class DashboardRepository : IDashboardRepository
    {
        NpgsqlConnection _connection = default!;
        NpgsqlTransaction? _transaction;

        public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
        {
            _connection = connection ?? throw new ArgumentNullException(nameof(connection));
            _transaction = transaction;
        }

        #region GetSummaryAsync
        public async Task<DashboardSummary> GetSummaryAsync(Guid companyId, string timeZone)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initialized.");

            await using var command = new NpgsqlCommand("get_dashboard_summary", _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_timezone", timeZone);

            await using var reader = await command.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                return new DashboardSummary();

            return new DashboardSummary
            {
                AttendancesToday = reader.GetInt32(reader.GetOrdinal("attendances_today")),
                InsideGeofence = reader.GetInt32(reader.GetOrdinal("inside_geofence")),
                RequiresReview = reader.GetInt32(reader.GetOrdinal("requires_review")),
                PendingAttendances = reader.GetInt32(reader.GetOrdinal("pending_attendances")),
                PendingEvidences = reader.GetInt32(reader.GetOrdinal("pending_evidences")),
                ActiveTasks = reader.GetInt32(reader.GetOrdinal("active_tasks"))
            };
        }
        #endregion
    }
}
