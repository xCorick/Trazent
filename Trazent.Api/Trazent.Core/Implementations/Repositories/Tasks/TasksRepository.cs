using System.Data;
using Npgsql;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using TaskEntity = Trazent.Infraestructure.Common.Entities.Tasks;

namespace Trazent.Core.Implementations.Repositories.Tasks
{
    public class TasksRepository : ITasksRepository
    {
        NpgsqlConnection _connection = default!;
        NpgsqlTransaction? _transaction;

        public void SetConnection(NpgsqlConnection connection, NpgsqlTransaction? transaction = null)
        {
            _connection = connection ?? throw new ArgumentNullException(nameof(connection));
            _transaction = transaction;
        }

        #region CreateTaskAsync
        /// <summary>Creates the task; with a clientId already used, returns that task with IsDuplicate = true.</summary>
        public async Task<(Guid Id, bool IsDuplicate)> CreateTaskAsync(TaskEntity task)
        {
            await using var command = CreateCommand("create_task");
            command.Parameters.AddWithValue("p_company_id", task.Company.Id);
            command.Parameters.AddWithValue("p_site_id", task.Site.Id);
            command.Parameters.AddWithValue("p_assigned_to_id", task.AssignedToId);
            command.Parameters.AddWithValue("p_created_by_id", task.CreatedById);
            command.Parameters.AddWithValue("p_title", task.Title);
            command.Parameters.AddWithValue("p_description", (object?)task.Description ?? DBNull.Value);
            command.Parameters.AddWithValue("p_due_at", (object?)task.DueAt ?? DBNull.Value);
            command.Parameters.AddWithValue("p_client_id", (object?)task.ClientId ?? DBNull.Value);

            await using var reader = await command.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
                throw new InvalidOperationException("create_task returned no row.");

            return (reader.GetGuid(reader.GetOrdinal("task_id")), reader.GetBoolean(reader.GetOrdinal("is_duplicate")));
        }
        #endregion

        #region GetTaskIdByClientIdAsync
        public async Task<Guid?> GetTaskIdByClientIdAsync(Guid clientId, Guid companyId)
        {
            await using var command = CreateCommand("get_task_id_by_client_id");
            command.Parameters.AddWithValue("p_client_id", clientId);
            command.Parameters.AddWithValue("p_company_id", companyId);
            return await command.ExecuteScalarAsync() is Guid id ? id : null;
        }
        #endregion

        #region GetTasksByCompanyAsync
        public async Task<List<TaskEntity>> GetTasksByCompanyAsync(
            Guid companyId, TaskStatusTypeEnum? status = null, Guid? assignedToId = null)
        {
            await using var command = CreateCommand("get_tasks_by_company");
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_assigned_to_id", (object?)assignedToId ?? DBNull.Value);
            command.Parameters.AddWithValue("p_status", status.HasValue ? (short)status.Value : DBNull.Value);
            command.Parameters.AddWithValue("p_limit", 500);
            return await ReadTasksAsync(command);
        }
        #endregion

        #region GetMyTasksAsync
        public async Task<List<TaskEntity>> GetMyTasksAsync(Guid userId)
        {
            await using var command = CreateCommand("get_my_tasks");
            command.Parameters.AddWithValue("p_id", userId);
            command.Parameters.AddWithValue("p_limit", 200);
            return await ReadTasksAsync(command);
        }
        #endregion

        #region GetTaskByIdAsync
        public async Task<TaskEntity?> GetTaskByIdAsync(Guid id, Guid companyId, Guid? assignedToId = null)
        {
            await using var command = CreateCommand("get_task_by_id");
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_user_id", (object?)assignedToId ?? DBNull.Value);
            var tasks = await ReadTasksAsync(command);
            return tasks.FirstOrDefault();
        }
        #endregion

        #region ChangeTaskStatusAsync
        public async Task ChangeTaskStatusAsync(Guid id, Guid companyId, Guid changedById, TaskStatusTypeEnum status)
        {
            await using var command = CreateCommand("change_task_status");
            command.Parameters.AddWithValue("p_id", id);
            command.Parameters.AddWithValue("p_company_id", companyId);
            command.Parameters.AddWithValue("p_changed_by_id", changedById);
            command.Parameters.AddWithValue("p_status", (short)status);
            await command.ExecuteScalarAsync();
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
        /// Reads the result of get_tasks_by_company, get_my_tasks or get_task_by_id: they share
        /// column names, and columns returned by only some of them are read when present.
        /// </summary>
        private static async Task<List<TaskEntity>> ReadTasksAsync(NpgsqlCommand command)
        {
            await using var reader = await command.ExecuteReaderAsync();
            var columns = Enumerable.Range(0, reader.FieldCount)
                .Select(reader.GetName)
                .ToHashSet(StringComparer.Ordinal);

            T? Get<T>(string column) =>
                columns.Contains(column) && !reader.IsDBNull(reader.GetOrdinal(column))
                    ? reader.GetFieldValue<T>(reader.GetOrdinal(column))
                    : default;

            var tasks = new List<TaskEntity>();
            while (await reader.ReadAsync())
            {
                tasks.Add(new TaskEntity
                {
                    Id = Get<Guid>("task_id"),
                    Title = Get<string>("title") ?? string.Empty,
                    Description = Get<string>("description"),
                    DueAt = Get<DateTime?>("due_at"),
                    Status = (TaskStatusTypeEnum)Get<short>("task_status"),
                    CompletedAt = Get<DateTime?>("completed_at"),
                    IsOverdue = Get<bool>("is_overdue"),
                    Site = new Sites
                    {
                        Id = Get<Guid>("site_id"),
                        Name = Get<string>("site_name") ?? string.Empty,
                        Address = Get<string>("site_address") ?? string.Empty,
                        Latitude = Get<double>("site_latitude"),
                        Longitude = Get<double>("site_longitude")
                    },
                    AssignedToId = Get<Guid>("assigned_to_id"),
                    AssignedToName = Get<string>("assigned_to_name"),
                    CreatedById = Get<Guid>("created_by_id"),
                    CreatedByName = Get<string>("created_by_name"),
                    EvidenceCount = Get<int>("evidence_count"),
                    PendingEvidences = Get<int>("pending_evidences"),
                    ApprovedEvidences = Get<int>("approved_evidences"),
                    RejectedEvidences = Get<int>("rejected_evidences"),
                    LastRejectionComment = Get<string>("last_rejection_comment"),
                    CreatedAt = Get<DateTime>("created_at"),
                    UpdatedAt = Get<DateTime?>("updated_at")
                });
            }

            return tasks;
        }
    }
}
