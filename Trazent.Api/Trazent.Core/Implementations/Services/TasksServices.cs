using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;
using Trazent.Infraestructure.Models.Exceptions;

namespace Trazent.Core.Implementations.Services
{
    public class TasksServices : ITasksServices
    {
        private readonly IAppDbContext _dbContext;
        private readonly ICoreUnitRepositories _repositories;

        private readonly IPushNotifier _push;
        private readonly IRealtimeNotifier _realtime;

        public TasksServices(
            IAppDbContext dbContext, ICoreUnitRepositories repositories, IPushNotifier push, IRealtimeNotifier realtime)
        {
            _dbContext = dbContext;
            _repositories = repositories;
            _push = push;
            _realtime = realtime;
        }

        private async Task<ICoreUnitRepositories> GetRepositoriesAsync()
        {
            await _dbContext.EnsureConnectionAsync();
            _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
            return _repositories;
        }

        #region CreateTaskAsync
        /// <summary>
        /// Creates a task. Idempotent by clientId (when the panel sends it): a retry returns the task already
        /// created, before any validation and without notifying again.
        /// </summary>
        public async Task<IResult<Tasks>> CreateTaskAsync(Tasks task)
        {
            if (string.IsNullOrWhiteSpace(task.Title))
                return Failure<Tasks>(ErrorCodes.BadUserInput, "Title is required.");
            if (task.ClientId == Guid.Empty)
                return Failure<Tasks>(ErrorCodes.BadUserInput, "Invalid clientId.");

            try
            {
                var repositories = await GetRepositoriesAsync();
                var companyId = task.Company.Id;

                if (task.ClientId is Guid clientId
                    && await repositories.TasksRepository.GetTaskIdByClientIdAsync(clientId, companyId) is Guid existingId)
                    return await GetTaskByIdAsync(existingId, companyId);

                var site = await repositories.SitesRepository.GetSiteByIdAsync(task.Site.Id, companyId);
                if (site is null)
                    return Failure<Tasks>(ErrorCodes.NotFound, "Site not found.");
                if (!site.IsActive)
                    return Failure<Tasks>(ErrorCodes.BadUserInput, "Site is inactive.");

                var assignee = await repositories.UsersRepository.GetUserById(task.AssignedToId, companyId);
                if (assignee is null)
                    return Failure<Tasks>(ErrorCodes.NotFound, "Contractor not found.");
                if (assignee.Role != RoleTypeEnum.CONTRACTOR || assignee.Status != StatusTypeEnum.ACTIVE)
                    return Failure<Tasks>(ErrorCodes.BadUserInput, "A task can only be assigned to an active contractor.");

                Guid id = Guid.Empty;
                var isDuplicate = false;
                await _dbContext.ExecuteInTransactionAsync(async () =>
                {
                    _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                    (id, isDuplicate) = await _repositories.TasksRepository.CreateTaskAsync(task);
                });

                // A duplicate here means the same request arrived twice at once; the first one already notified.
                var result = await GetTaskByIdAsync(id, companyId);
                if (result.Data is { } created && !isDuplicate)
                {
                    await _realtime.ToUserAndStaffAsync(created.AssignedToId, new RealtimeEvent(
                        RealtimeEntities.Task, RealtimeActions.Created, id,
                        SiteId: created.Site?.Id ?? site.Id, UserId: created.AssignedToId));
                    await _push.NotifyUserAsync(created.AssignedToId, new PushMessage(
                        "New task",
                        $"{created.Title} at {created.Site?.Name ?? site.Name}.",
                        new Dictionary<string, string> { ["type"] = "task_assigned", ["taskId"] = id.ToString() }));
                }
                return result;
            }
            catch (ApiException ex) { return Result.Failed<Tasks>(ex.ToError()); }
        }
        #endregion

        #region GetTasksByCompanyAsync
        public async Task<IResult<List<Tasks>>> GetTasksByCompanyAsync(
            Guid companyId, TaskStatusTypeEnum? status = null, Guid? assignedToId = null)
        {
            try
            {
                var repositories = await GetRepositoriesAsync();
                return Result.Success(await repositories.TasksRepository.GetTasksByCompanyAsync(companyId, status, assignedToId));
            }
            catch (ApiException ex) { return Result.Failed<List<Tasks>>(ex.ToError()); }
        }
        #endregion

        #region GetMyTasksAsync
        public async Task<IResult<List<Tasks>>> GetMyTasksAsync(Guid userId)
        {
            try
            {
                var repositories = await GetRepositoriesAsync();
                return Result.Success(await repositories.TasksRepository.GetMyTasksAsync(userId));
            }
            catch (ApiException ex) { return Result.Failed<List<Tasks>>(ex.ToError()); }
        }
        #endregion

        #region GetTaskByIdAsync
        public async Task<IResult<Tasks>> GetTaskByIdAsync(Guid id, Guid companyId, Guid? assignedToId = null)
        {
            try
            {
                var repositories = await GetRepositoriesAsync();
                var task = await repositories.TasksRepository.GetTaskByIdAsync(id, companyId, assignedToId);
                return task is null
                    ? Failure<Tasks>(ErrorCodes.NotFound, "Task not found.")
                    : Result.Success(task);
            }
            catch (ApiException ex) { return Result.Failed<Tasks>(ex.ToError()); }
        }
        #endregion

        #region ChangeTaskStatusAsync
        /// <summary>
        /// Changes the task status. A completed task can be reopened; the database function
        /// clears completed_at when the status is no longer "Completed" (D-16).
        /// </summary>
        public async Task<IResult<Tasks>> ChangeTaskStatusAsync(
            Guid id, Guid companyId, Guid changedById, TaskStatusTypeEnum status)
        {
            if (!Enum.IsDefined(status))
                return Failure<Tasks>(ErrorCodes.BadUserInput, "Invalid task status.");

            try
            {
                var repositories = await GetRepositoriesAsync();
                var current = await repositories.TasksRepository.GetTaskByIdAsync(id, companyId);
                if (current is null)
                    return Failure<Tasks>(ErrorCodes.NotFound, "Task not found.");

                // D-31: a task is completed only with at least one approved evidence.
                if (status == TaskStatusTypeEnum.COMPLETED)
                {
                    var evidences = await repositories.EvidencesRepository.GetEvidencesByTaskAsync(id, companyId);
                    if (!evidences.Any(e => e.ReviewStatus == ReviewStatusTypeEnum.APPROVED))
                        return Failure<Tasks>(ErrorCodes.BadUserInput, "The task needs at least one approved evidence.");
                }

                await _dbContext.ExecuteInTransactionAsync(async () =>
                {
                    _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                    await _repositories.TasksRepository.ChangeTaskStatusAsync(id, companyId, changedById, status);
                });

                var result = await GetTaskByIdAsync(id, companyId);
                if (result.Data is { } updated)
                    await _realtime.ToUserAndStaffAsync(updated.AssignedToId, new RealtimeEvent(
                        RealtimeEntities.Task, RealtimeActions.StatusChanged, id,
                        SiteId: updated.Site?.Id, UserId: updated.AssignedToId));

                if (result.Data is { } changed
                    && status == TaskStatusTypeEnum.COMPLETED
                    && current.Status != TaskStatusTypeEnum.COMPLETED)
                    await _push.NotifyUserAsync(changed.AssignedToId, new PushMessage(
                        "Task completed",
                        $"{changed.Title} was marked as completed.",
                        new Dictionary<string, string> { ["type"] = "task_completed", ["taskId"] = id.ToString() }));
                return result;
            }
            catch (ApiException ex) { return Result.Failed<Tasks>(ex.ToError()); }
        }
        #endregion

        private static IResult<T> Failure<T>(string code, string message) =>
            Result.Failed<T>(new Error(code, message));
    }
}
