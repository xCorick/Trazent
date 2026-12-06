using System.Data;
using Npgsql;
using NpgsqlTypes;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Implementations.Repositories.Attendances
{
    public class AttendancesRepository : IAttendancesRepository
    {
        NpgsqlConnection _connection = default!;
        NpgsqlTransaction? _transaction;

        public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
        {
            _connection = connection ?? throw new ArgumentNullException(nameof(connection));
            _transaction = transaction;
        }

        #region RegisterAttendanceAsync
        public async Task<Guid> RegisterAttendanceAsync(Attendance attendance, int openCheckInHours)
        {
            await using var command = CreateCommand("register_attendance");
            command.Parameters.AddWithValue("p_client_id", attendance.ClientId);
            command.Parameters.AddWithValue("p_user_id", attendance.User.Id);
            command.Parameters.AddWithValue("p_site_id", attendance.Site.Id);
            command.Parameters.AddWithValue("p_type", (short)attendance.Type);
            command.Parameters.AddWithValue("p_captured_at_device", attendance.CapturedAtDevice);
            command.Parameters.AddWithValue("p_latitude", attendance.Latitude);
            command.Parameters.AddWithValue("p_longitude", attendance.Longitude);
            command.Parameters.Add(new NpgsqlParameter("p_accuracy_meters", NpgsqlDbType.Real)
            {
                Value = (object?)attendance.AccuracyMeters ?? DBNull.Value
            });
            command.Parameters.AddWithValue("p_is_mocked", attendance.IsMocked);
            command.Parameters.AddWithValue("p_photo_key", attendance.PhotoKey);
            command.Parameters.AddWithValue("p_sync_status", (short)attendance.StatusSync);
            command.Parameters.AddWithValue("p_open_check_in_hours", openCheckInHours);

            await using var reader = await command.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                throw new InvalidOperationException("register_attendance returned no row.");

            return reader.GetGuid(reader.GetOrdinal("attendance_id"));
        }
        #endregion

        #region GetAttendancesByCompanyAsync
        public async Task<List<Attendance>> GetAttendancesByCompanyAsync(
            Guid companyId, DateTime? from = null, DateTime? to = null, Guid? siteId = null, Guid? userId = null)
        {
            await using var command = CreateCommand("get_attendances_by_company");
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_site_id", (object?)siteId ?? DBNull.Value);
            command.Parameters.AddWithValue("p_user_id", (object?)userId ?? DBNull.Value);
            command.Parameters.AddWithValue("p_from", (object?)from ?? DBNull.Value);
            command.Parameters.AddWithValue("p_to", (object?)to ?? DBNull.Value);
            command.Parameters.AddWithValue("p_limit", 5000);
            return await ReadAttendancesAsync(command);
        }
        #endregion

        #region GetMyAttendancesAsync
        public async Task<List<Attendance>> GetMyAttendancesAsync(Guid userId)
        {
            await using var command = CreateCommand("get_my_attendances");
            command.Parameters.AddWithValue("p_id", userId);
            command.Parameters.AddWithValue("p_limit", 200);
            return await ReadAttendancesAsync(command);
        }
        #endregion

        #region GetAttendanceByIdAsync
        public async Task<Attendance?> GetAttendanceByIdAsync(Guid id, Guid companyId, Guid? userId = null)
        {
            await using var command = CreateCommand("get_attendance_by_id");
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_user_id", (object?)userId ?? DBNull.Value);
            return (await ReadAttendancesAsync(command)).FirstOrDefault();
        }
        #endregion

        #region ReviewAttendanceAsync
        public async Task ReviewAttendanceAsync(
            Guid id, Guid companyId, Guid reviewerId, ReviewStatusTypeEnum status,
            VerificationMethodTypeEnum verificationMethod, string? comment)
        {
            await using var command = CreateCommand("review_attendance");
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_reviewer_id", reviewerId);
            command.Parameters.AddWithValue("p_review_status", (short)status);
            command.Parameters.AddWithValue("p_verification_method", (short)verificationMethod);
            command.Parameters.AddWithValue("p_comment", (object?)comment ?? DBNull.Value);
            await using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync()) { }
        }
        #endregion

        #region ClientIdIsRegisteredAsync
        public async Task<bool> ClientIdIsRegisteredAsync(Guid clientId)
        {
            await using var command = CreateCommand("client_id_is_registered");
            command.Parameters.AddWithValue("p_client_id", clientId);
            return (bool)(await command.ExecuteScalarAsync())!;
        }
        #endregion

        private NpgsqlCommand CreateCommand(string function)
        {
            if (_connection == null)
                throw new InvalidOperationException("Connection not initialized.");

            return new NpgsqlCommand(function, _connection, _transaction)
            {
                CommandType = CommandType.StoredProcedure
            };
        }

        /// <summary>
        /// Reads get_attendances_by_company, get_my_attendances or get_attendance_by_id: they share
        /// column names, and columns returned by only some of them are read when present.
        /// </summary>
        private static async Task<List<Attendance>> ReadAttendancesAsync(NpgsqlCommand command)
        {
            await using var reader = await command.ExecuteReaderAsync();
            var columns = Enumerable.Range(0, reader.FieldCount)
                .Select(reader.GetName)
                .ToHashSet(StringComparer.Ordinal);

            T? Get<T>(string column) =>
                columns.Contains(column) && !reader.IsDBNull(reader.GetOrdinal(column))
                    ? reader.GetFieldValue<T>(reader.GetOrdinal(column))
                    : default;

            var attendances = new List<Attendance>();
            while (await reader.ReadAsync())
            {
                attendances.Add(new Attendance
                {
                    Id = Get<Guid>("attendance_id"),
                    ClientId = Get<Guid>("client_id"),
                    User = new Users
                    {
                        Id = Get<Guid>("user_id"),
                        FullName = Get<string>("user_full_name") ?? string.Empty
                    },
                    Site = new Sites
                    {
                        Id = Get<Guid>("site_id"),
                        Name = Get<string>("site_name") ?? string.Empty
                    },
                    Type = (AttendanceTypeEnum)Get<short>("attendance_type"),
                    CapturedAtDevice = Get<DateTime>("captured_at_device"),
                    ReceivedAtServer = Get<DateTime>("received_at_server"),
                    Latitude = Get<double>("latitude"),
                    Longitude = Get<double>("longitude"),
                    AccuracyMeters = Get<float?>("accuracy_meters"),
                    DistanceMeters = Get<float>("distance_meters"),
                    IsMocked = Get<bool>("is_mocked"),
                    PhotoKey = Get<string>("photo_key") ?? string.Empty,
                    GeofenceStatus = (GeofenceStatusType)Get<short>("geofence_status"),
                    StatusSync = (SyncStatusTypeEnum)Get<short>("sync_status"),
                    RequiresReview = Get<bool>("requires_review"),
                    ReviewStatus = (ReviewStatusTypeEnum)Get<short>("review_status"),
                    VerificationMethod = (VerificationMethodTypeEnum?)Get<short?>("verification_method"),
                    ReviewerId = Get<Guid?>("reviewer_id"),
                    ReviewerName = Get<string>("reviewer_full_name"),
                    ReviewerComment = Get<string>("reviewer_comment"),
                    ReviewedAt = Get<DateTime?>("reviewed_at")
                });
            }

            return attendances;
        }
    }
}
