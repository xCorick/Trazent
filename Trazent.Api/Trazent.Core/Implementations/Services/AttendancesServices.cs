using System.Globalization;
using Microsoft.Extensions.Options;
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

public sealed class AttendancesServices : IAttendancesServices
{
    private readonly IAppDbContext _dbContext;
    private readonly ICoreUnitRepositories _repositories;
    private readonly IPhotoStorage _photos;
    private readonly IRealtimeNotifier _realtime;
    private readonly IPushNotifier _push;
    private readonly TimeZoneInfo _timeZone;
    private readonly int _openCheckInHours;

    public AttendancesServices(
        IAppDbContext dbContext,
        ICoreUnitRepositories repositories,
        IPhotoStorage photos,
        IOptions<AttendanceSettings> settings,
        IRealtimeNotifier realtime,
        IPushNotifier push)
    {
        _dbContext = dbContext;
        _repositories = repositories;
        _photos = photos;
        _realtime = realtime;
        _push = push;
        _timeZone = TimeZoneInfo.FindSystemTimeZoneById(settings.Value.TimeZone);
        _openCheckInHours = settings.Value.OpenCheckInHours > 0 ? settings.Value.OpenCheckInHours : 16;
    }

    private async Task<ICoreUnitRepositories> GetRepositoriesAsync()
    {
        await _dbContext.EnsureConnectionAsync();
        _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
        return _repositories;
    }

    #region RegisterAttendanceAsync
    /// <summary>
    /// Registers a check-in/out. Idempotent by clientId: a retry returns the record already stored.
    /// The database enforces D-15 (only sites assigned to the contractor), D-33 (one open check-in at a time,
    /// a check-in stays open for Attendance:OpenCheckInHours, default 16) and computes the geofence.
    /// </summary>
    public async Task<IResult<Attendance>> RegisterAttendanceAsync(Attendance attendance, Guid companyId)
    {
        if (!Enum.IsDefined(attendance.Type))
            return Failure<Attendance>(ErrorCodes.BadUserInput, "Invalid attendance type.");
        if (attendance.Latitude is < -90 or > 90 || attendance.Longitude is < -180 or > 180)
            return Failure<Attendance>(ErrorCodes.BadUserInput, "Invalid coordinates.");
        if (attendance.AccuracyMeters is < 0)
            return Failure<Attendance>(ErrorCodes.BadUserInput, "Invalid GPS accuracy.");

        var photoError = await _photos.ValidateAsync(UploadKind.ATTENDANCE, attendance.PhotoKey);
        if (photoError is not null)
            return Failure<Attendance>(ErrorCodes.BadUserInput, photoError);

        try
        {
            await GetRepositoriesAsync();
            Guid id = Guid.Empty;
            await _dbContext.ExecuteInTransactionAsync(async () =>
            {
                _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                id = await _repositories.AttendancesRepository.RegisterAttendanceAsync(attendance, _openCheckInHours);
            });

            var result = await GetByIdAsync(id, companyId, attendance.User.Id);
            if (result.Data is { } registered)
                await _realtime.ToStaffAsync(new RealtimeEvent(
                    RealtimeEntities.Attendance, RealtimeActions.Created, id,
                    SiteId: registered.Site?.Id, UserId: registered.User?.Id));
            return result;
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.RaiseException)
        {
            return ex.MessageText switch
            {
                "SITE_NOT_ASSIGNED" => Failure<Attendance>(ErrorCodes.Forbidden, "You are not assigned to this site."),
                "SITE_NOT_FOUND" => Failure<Attendance>(ErrorCodes.NotFound, "Site not found."),
                "SITE_INACTIVE" => Failure<Attendance>(ErrorCodes.BadUserInput, "Site is inactive."),
                "USER_NOT_ALLOWED" => Failure<Attendance>(ErrorCodes.Forbidden, "Only active contractors can register attendance."),
                // The database sends the name of the site with the open check-in as the HINT.
                "CHECK_IN_ALREADY_OPEN" => Failure<Attendance>(ErrorCodes.Conflict,
                    string.IsNullOrWhiteSpace(ex.Hint)
                        ? "Check out of your current site before checking in again."
                        : $"Check out of {ex.Hint} before checking in again."),
                "NO_OPEN_CHECK_IN" => Failure<Attendance>(ErrorCodes.BadUserInput, "There is no open check-in at this site."),
                _ => throw ex
            };
        }
        catch (ApiException ex) { return Result.Failed<Attendance>(ex.ToError()); }
    }
    #endregion

    #region GetTodayAsync
    /// <summary>All the company's attendances received today in the configured time zone.</summary>
    public async Task<IResult<List<Attendance>>> GetTodayAsync(Guid companyId)
    {
        try
        {
            var localNow = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, _timeZone);
            var localStart = new DateTimeOffset(localNow.Date, localNow.Offset);
            var from = localStart.UtcDateTime;
            var to = localStart.AddDays(1).UtcDateTime;

            var repositories = await GetRepositoriesAsync();
            var attendances = await repositories.AttendancesRepository.GetAttendancesByCompanyAsync(companyId, from, to);
            return Result.Success(WithPhotoUrls(attendances));
        }
        catch (ApiException ex) { return Result.Failed<List<Attendance>>(ex.ToError()); }
    }
    #endregion

    #region GetMineAsync
    public async Task<IResult<List<Attendance>>> GetMineAsync(Guid userId)
    {
        try
        {
            var repositories = await GetRepositoriesAsync();
            return Result.Success(WithPhotoUrls(await repositories.AttendancesRepository.GetMyAttendancesAsync(userId)));
        }
        catch (ApiException ex) { return Result.Failed<List<Attendance>>(ex.ToError()); }
    }
    #endregion

    #region GetReportAsync
    private const int MaxReportDays = 92;

    /// <summary>
    /// The company's attendances between two days (both inclusive), optionally filtered by site and contractor.
    /// Days are in the configured time zone, the same as <see cref="GetTodayAsync"/>.
    /// </summary>
    public async Task<IResult<List<Attendance>>> GetReportAsync(
        Guid companyId, DateOnly from, DateOnly to, Guid? siteId, Guid? userId)
    {
        if (to < from)
            return Failure<List<Attendance>>(ErrorCodes.BadUserInput, "The end date is before the start date.");
        if (to.DayNumber - from.DayNumber + 1 > MaxReportDays)
            return Failure<List<Attendance>>(ErrorCodes.BadUserInput, $"The range can't exceed {MaxReportDays} days.");

        try
        {
            var start = LocalDayStartUtc(from);
            var end = LocalDayStartUtc(to.AddDays(1));

            var repositories = await GetRepositoriesAsync();
            var attendances = await repositories.AttendancesRepository.GetAttendancesByCompanyAsync(
                companyId, start, end, siteId, userId);
            return Result.Success(WithPhotoUrls(attendances));
        }
        catch (ApiException ex) { return Result.Failed<List<Attendance>>(ex.ToError()); }
    }

    /// <summary>UTC instant at which <paramref name="day"/> starts in the configured time zone.</summary>
    private DateTime LocalDayStartUtc(DateOnly day)
    {
        var localMidnight = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        return new DateTimeOffset(localMidnight, _timeZone.GetUtcOffset(localMidnight)).UtcDateTime;
    }
    #endregion

    #region ReviewAttendanceAsync
    /// <summary>Accepts or rejects an attendance. Rejecting requires a comment.</summary>
    public async Task<IResult<Attendance>> ReviewAttendanceAsync(
        Guid id, Guid companyId, Guid reviewerId, bool accept,
        VerificationMethodTypeEnum verificationMethod, string? comment)
    {
        if (!Enum.IsDefined(verificationMethod))
            return Failure<Attendance>(ErrorCodes.BadUserInput, "Invalid verification method.");

        comment = string.IsNullOrWhiteSpace(comment) ? null : comment.Trim();
        if (!accept && comment is null)
            return Failure<Attendance>(ErrorCodes.BadUserInput, "A comment is required to reject an attendance.");
        if (comment is { Length: > 500 })
            return Failure<Attendance>(ErrorCodes.BadUserInput, "The comment exceeds 500 characters.");

        try
        {
            var repositories = await GetRepositoriesAsync();
            var current = await repositories.AttendancesRepository.GetAttendanceByIdAsync(id, companyId);
            if (current is null)
                return Failure<Attendance>(ErrorCodes.NotFound, "Attendance not found.");

            var status = accept ? ReviewStatusTypeEnum.APPROVED : ReviewStatusTypeEnum.REJECTED;
            await _dbContext.ExecuteInTransactionAsync(async () =>
            {
                _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
                await _repositories.AttendancesRepository.ReviewAttendanceAsync(
                    id, companyId, reviewerId, status, verificationMethod, comment);
            });

            var reviewed = await GetByIdAsync(id, companyId);
            if (reviewed.Data is { } attendance)
            {
                await _realtime.ToUserAndStaffAsync(attendance.User.Id, new RealtimeEvent(
                    RealtimeEntities.Attendance, RealtimeActions.Reviewed, id,
                    SiteId: attendance.Site?.Id, UserId: attendance.User.Id));

                // Only a new rejection notifies: rejecting it again doesn't send a second push.
                if (!accept && current.ReviewStatus != ReviewStatusTypeEnum.REJECTED)
                    await NotifyRejectionAsync(attendance, comment!);
            }
            return reviewed;
        }
        catch (ApiException ex) { return Result.Failed<Attendance>(ex.ToError()); }
    }

    /// <summary>Tells the contractor that the supervisor rejected their check-in or check-out, and why.</summary>
    private Task NotifyRejectionAsync(Attendance attendance, string comment)
    {
        var movement = attendance.Type == AttendanceTypeEnum.CHECK_IN ? "check-in" : "check-out";
        var site = string.IsNullOrWhiteSpace(attendance.Site?.Name) ? "your site" : attendance.Site.Name;
        var day = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(attendance.CapturedAtDevice, DateTimeKind.Utc), _timeZone).ToString("MMM d", CultureInfo.InvariantCulture);

        return _push.NotifyUserAsync(attendance.User.Id, new PushMessage(
            "Attendance rejected",
            $"Your {movement} at {site} on {day} was rejected: {comment}",
            new Dictionary<string, string>
            {
                ["type"] = "attendance_reviewed",
                ["attendanceId"] = attendance.Id.ToString(),
                ["siteId"] = attendance.Site?.Id.ToString() ?? string.Empty,
                ["status"] = nameof(ReviewStatusTypeEnum.REJECTED)
            }));
    }
    #endregion

    private async Task<IResult<Attendance>> GetByIdAsync(Guid id, Guid companyId, Guid? userId = null)
    {
        var repositories = await GetRepositoriesAsync();
        var attendance = await repositories.AttendancesRepository.GetAttendanceByIdAsync(id, companyId, userId);
        if (attendance is null)
            return Failure<Attendance>(ErrorCodes.NotFound, "Attendance not found.");

        attendance.PhotoUrl = _photos.BuildUrl(attendance.PhotoKey);
        return Result.Success(attendance);
    }

    private List<Attendance> WithPhotoUrls(List<Attendance> attendances)
    {
        foreach (var attendance in attendances)
            attendance.PhotoUrl = _photos.BuildUrl(attendance.PhotoKey);
        return attendances;
    }

    private static IResult<T> Failure<T>(string code, string message) =>
        Result.Failed<T>(new Error(code, message));
}
