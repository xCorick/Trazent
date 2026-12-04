using Npgsql;
using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;
using Trazent.Infraestructure.Models.Exceptions;

namespace Trazent.Core.Implementations.Services;

public sealed class EvidencesServices : IEvidencesServices
{
    private const int MaxCommentLength = 500;

    private readonly IAppDbContext _dbContext;
    private readonly ICoreUnitRepositories _repositories;
    private readonly IPhotoStorage _photos;
    private readonly IPushNotifier _push;
    private readonly IRealtimeNotifier _realtime;

    public EvidencesServices(
        IAppDbContext dbContext, ICoreUnitRepositories repositories, IPhotoStorage photos,
        IPushNotifier push, IRealtimeNotifier realtime)
    {
        _dbContext = dbContext;
        _repositories = repositories;
        _photos = photos;
        _push = push;
        _realtime = realtime;
    }

    private async Task<ICoreUnitRepositories> GetRepositoriesAsync()
    {
        await _dbContext.EnsureConnectionAsync();
        _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
        return _repositories;
    }

    #region RegisterEvidenceAsync
    /// <summary>
    /// Registers a photo that backs a task. Idempotent by clientId: a retry returns the record already stored.
    /// The database checks the task is the contractor's, still open, and moves a pending task to in progress.
    /// </summary>
    public async Task<IResult<Evidence>> RegisterEvidenceAsync(Evidence evidence, Guid companyId)
    {
        if (evidence.Comment is { Length: > MaxCommentLength })
            return Failure<Evidence>(ErrorCodes.BadUserInput, "The comment exceeds 500 characters.");

        var photoError = await _photos.ValidateAsync(UploadKind.EVIDENCE, evidence.FileKey);
        if (photoError is not null)
            return Failure<Evidence>(ErrorCodes.BadUserInput, photoError);

        try
        {
            await GetRepositoriesAsync();
            Guid id = Guid.Empty;
            await _dbContext.ExecuteInTransactionAsync(async () =>
            {
                _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                id = await _repositories.EvidencesRepository.RegisterEvidenceAsync(evidence);
            });

            var result = await GetByIdAsync(id, companyId, evidence.User.Id);
            // The task may have moved to in progress too; the taskId lets the panel refresh it.
            if (result.Data is { } registered)
                await _realtime.ToStaffAsync(new RealtimeEvent(
                    RealtimeEntities.Evidence, RealtimeActions.Created, id,
                    TaskId: registered.Task?.Id, UserId: registered.User?.Id));
            return result;
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.RaiseException)
        {
            return ex.MessageText switch
            {
                "TASK_NOT_FOUND" => Failure<Evidence>(ErrorCodes.NotFound, "Task not found."),
                "TASK_NOT_ASSIGNED" => Failure<Evidence>(ErrorCodes.Forbidden, "This task is not assigned to you."),
                "TASK_CLOSED" => Failure<Evidence>(ErrorCodes.BadUserInput, "The task is completed or cancelled."),
                "USER_NOT_ALLOWED" => Failure<Evidence>(ErrorCodes.Forbidden, "Only active contractors can register evidence."),
                _ => throw ex
            };
        }
        catch (ApiException ex) { return Result.Failed<Evidence>(ex.ToError()); }
    }
    #endregion

    #region GetEvidencesByCompanyAsync
    public async Task<IResult<List<Evidence>>> GetEvidencesByCompanyAsync(
        Guid companyId, ReviewStatusTypeEnum? status = null, Guid? taskId = null)
    {
        try
        {
            var repositories = await GetRepositoriesAsync();
            return Result.Success(WithFileUrls(
                await repositories.EvidencesRepository.GetEvidencesByCompanyAsync(companyId, status, taskId)));
        }
        catch (ApiException ex) { return Result.Failed<List<Evidence>>(ex.ToError()); }
    }
    #endregion

    #region GetEvidencesByTaskAsync
    public async Task<IResult<List<Evidence>>> GetEvidencesByTaskAsync(Guid taskId, Guid companyId, Guid? userId = null)
    {
        try
        {
            var repositories = await GetRepositoriesAsync();
            if (await repositories.TasksRepository.GetTaskByIdAsync(taskId, companyId, userId) is null)
                return Failure<List<Evidence>>(ErrorCodes.NotFound, "Task not found.");

            return Result.Success(WithFileUrls(
                await repositories.EvidencesRepository.GetEvidencesByTaskAsync(taskId, companyId, userId)));
        }
        catch (ApiException ex) { return Result.Failed<List<Evidence>>(ex.ToError()); }
    }
    #endregion

    #region ReviewEvidenceAsync
    /// <summary>Approves or rejects an evidence. Rejecting requires a comment.</summary>
    public async Task<IResult<Evidence>> ReviewEvidenceAsync(
        Guid id, Guid companyId, Guid reviewerId, bool approve, string? comment)
    {
        comment = string.IsNullOrWhiteSpace(comment) ? null : comment.Trim();
        if (!approve && comment is null)
            return Failure<Evidence>(ErrorCodes.BadUserInput, "A comment is required to reject an evidence.");
        if (comment is { Length: > MaxCommentLength })
            return Failure<Evidence>(ErrorCodes.BadUserInput, "The comment exceeds 500 characters.");

        try
        {
            var repositories = await GetRepositoriesAsync();
            if (await repositories.EvidencesRepository.GetEvidenceByIdAsync(id, companyId) is null)
                return Failure<Evidence>(ErrorCodes.NotFound, "Evidence not found.");

            var status = approve ? ReviewStatusTypeEnum.APPROVED : ReviewStatusTypeEnum.REJECTED;
            await _dbContext.ExecuteInTransactionAsync(async () =>
            {
                _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                await _repositories.EvidencesRepository.ReviewEvidenceAsync(id, companyId, reviewerId, status, comment);
            });

            var result = await GetByIdAsync(id, companyId);
            if (result.Data is { } evidence)
            {
                await _realtime.ToUserAndStaffAsync(evidence.User.Id, new RealtimeEvent(
                    RealtimeEntities.Evidence, RealtimeActions.Reviewed, id,
                    TaskId: evidence.Task?.Id, UserId: evidence.User.Id));
                await NotifyReviewAsync(evidence, approve, comment);
            }
            return result;
        }
        catch (ApiException ex) { return Result.Failed<Evidence>(ex.ToError()); }
    }

    /// <summary>Tells the contractor who uploaded the evidence that it was approved or rejected.</summary>
    private Task NotifyReviewAsync(Evidence evidence, bool approved, string? comment)
    {
        var title = evidence.Task?.Title ?? "your task";
        var data = new Dictionary<string, string>
        {
            ["type"] = "evidence_reviewed",
            ["taskId"] = evidence.Task?.Id.ToString() ?? string.Empty,
            ["evidenceId"] = evidence.Id.ToString(),
            ["status"] = approved ? nameof(ReviewStatusTypeEnum.APPROVED) : nameof(ReviewStatusTypeEnum.REJECTED)
        };

        var message = approved
            ? new PushMessage("Evidence approved", $"Your evidence for \"{title}\" was approved.", data)
            : new PushMessage("Evidence rejected", $"{title}: {comment}", data);
        return _push.NotifyUserAsync(evidence.User.Id, message);
    }
    #endregion

    private async Task<IResult<Evidence>> GetByIdAsync(Guid id, Guid companyId, Guid? userId = null)
    {
        var repositories = await GetRepositoriesAsync();
        var evidence = await repositories.EvidencesRepository.GetEvidenceByIdAsync(id, companyId, userId);
        if (evidence is null)
            return Failure<Evidence>(ErrorCodes.NotFound, "Evidence not found.");

        evidence.FileUrl = _photos.BuildUrl(evidence.FileKey);
        return Result.Success(evidence);
    }

    private List<Evidence> WithFileUrls(List<Evidence> evidences)
    {
        foreach (var evidence in evidences)
            evidence.FileUrl = _photos.BuildUrl(evidence.FileKey);
        return evidences;
    }

    private static IResult<T> Failure<T>(string code, string message) =>
        Result.Failed<T>(new Error(code, message));
}
