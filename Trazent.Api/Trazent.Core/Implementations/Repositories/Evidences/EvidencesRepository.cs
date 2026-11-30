using System.Data;
using Npgsql;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using TaskEntity = Trazent.Infraestructure.Common.Entities.Tasks;

namespace Trazent.Core.Implementations.Repositories.Evidences
{
    public class EvidencesRepository : IEvidencesRepository
    {
        NpgsqlConnection _connection = default!;
        NpgsqlTransaction? _transaction;

        public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
        {
            _connection = connection ?? throw new ArgumentNullException(nameof(connection));
            _transaction = transaction;
        }

        #region RegisterEvidenceAsync
        public async Task<Guid> RegisterEvidenceAsync(Evidence evidence)
        {
            await using var command = CreateCommand("register_evidence");
            command.Parameters.AddWithValue("p_client_id", evidence.ClientId);
            command.Parameters.AddWithValue("p_user_id", evidence.User.Id);
            command.Parameters.AddWithValue("p_task_id", evidence.Task.Id);
            command.Parameters.AddWithValue("p_file_key", evidence.FileKey);
            command.Parameters.AddWithValue("p_captured_at_device", evidence.CapturedAtDevice);
            command.Parameters.AddWithValue("p_comment", (object?)evidence.Comment ?? DBNull.Value);
            command.Parameters.AddWithValue("p_latitude", (object?)evidence.Latitude ?? DBNull.Value);
            command.Parameters.AddWithValue("p_longitude", (object?)evidence.Longitude ?? DBNull.Value);

            await using var reader = await command.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                throw new InvalidOperationException("register_evidence returned no row.");

            return reader.GetGuid(reader.GetOrdinal("evidence_id"));
        }
        #endregion

        #region GetEvidencesByCompanyAsync
        public async Task<List<Evidence>> GetEvidencesByCompanyAsync(
            Guid companyId, ReviewStatusTypeEnum? status = null, Guid? taskId = null)
        {
            await using var command = CreateCommand("get_evidences_by_company");
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_review_status", status.HasValue ? (short)status.Value : DBNull.Value);
            command.Parameters.AddWithValue("p_task_id", (object?)taskId ?? DBNull.Value);
            command.Parameters.AddWithValue("p_limit", 500);
            return await ReadEvidencesAsync(command);
        }
        #endregion

        #region GetEvidencesByTaskAsync
        public async Task<List<Evidence>> GetEvidencesByTaskAsync(Guid taskId, Guid companyId, Guid? userId = null)
        {
            await using var command = CreateCommand("get_evidences_by_task");
            command.Parameters.AddWithValue("p_id", taskId);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_user_id", (object?)userId ?? DBNull.Value);
            return await ReadEvidencesAsync(command);
        }
        #endregion

        #region GetEvidenceByIdAsync
        public async Task<Evidence?> GetEvidenceByIdAsync(Guid id, Guid companyId, Guid? userId = null)
        {
            await using var command = CreateCommand("get_evidence_by_id");
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_user_id", (object?)userId ?? DBNull.Value);
            return (await ReadEvidencesAsync(command)).FirstOrDefault();
        }
        #endregion

        #region ReviewEvidenceAsync
        public async Task ReviewEvidenceAsync(
            Guid id, Guid companyId, Guid reviewerId, ReviewStatusTypeEnum status, string? comment)
        {
            await using var command = CreateCommand("review_evidence");
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_reviewer_id", reviewerId);
            command.Parameters.AddWithValue("p_review_status", (short)status);
            command.Parameters.AddWithValue("p_comment", (object?)comment ?? DBNull.Value);
            await using var reader = await command.ExecuteReaderAsync();
            while (await reader.ReadAsync()) { }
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
        /// Reads get_evidences_by_company, get_evidences_by_task or get_evidence_by_id: they share
        /// column names, and columns returned by only some of them are read when present.
        /// </summary>
        private static async Task<List<Evidence>> ReadEvidencesAsync(NpgsqlCommand command)
        {
            await using var reader = await command.ExecuteReaderAsync();
            var columns = Enumerable.Range(0, reader.FieldCount)
                .Select(reader.GetName)
                .ToHashSet(StringComparer.Ordinal);

            T? Get<T>(string column) =>
                columns.Contains(column) && !reader.IsDBNull(reader.GetOrdinal(column))
                    ? reader.GetFieldValue<T>(reader.GetOrdinal(column))
                    : default;

            var evidences = new List<Evidence>();
            while (await reader.ReadAsync())
            {
                evidences.Add(new Evidence
                {
                    Id = Get<Guid>("evidence_id"),
                    ClientId = Get<Guid>("client_id"),
                    Task = new TaskEntity
                    {
                        Id = Get<Guid>("task_id"),
                        Title = Get<string>("task_title") ?? string.Empty,
                        Site = new Sites
                        {
                            Id = Get<Guid>("site_id"),
                            Name = Get<string>("site_name") ?? string.Empty
                        }
                    },
                    User = new Users
                    {
                        Id = Get<Guid>("uploaded_by_id"),
                        FullName = Get<string>("uploaded_by_name") ?? string.Empty
                    },
                    FileKey = Get<string>("file_key") ?? string.Empty,
                    Comment = Get<string>("evidence_comment"),
                    Latitude = Get<double?>("latitude"),
                    Longitude = Get<double?>("longitude"),
                    CapturedAtDevice = Get<DateTime>("captured_at_device"),
                    UploadedAt = Get<DateTime>("uploaded_at"),
                    ReviewStatus = (ReviewStatusTypeEnum)Get<short>("review_status"),
                    ReviewerId = Get<Guid?>("reviewer_id"),
                    ReviewerName = Get<string>("reviewer_name"),
                    ReviewerComment = Get<string>("reviewer_comment"),
                    ReviewedAt = Get<DateTime?>("reviewed_at")
                });
            }

            return evidences;
        }
    }
}
