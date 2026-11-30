using System.Globalization;
using System.Security.Claims;
using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.AttendancesType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("attendances")]
public sealed class AttendancesController : AppControllerBase
{
    private const string AdminOrSupervisor = "0,1";
    private const string Contractor = "2";

    private readonly IAttendancesServices _services;

    public AttendancesController(IAttendancesServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    /// <summary>The company's attendances received today (web panel).</summary>
    [Authorize(Roles = AdminOrSupervisor)]
    [Query("today", typeof(List<AttendanceType>))]
    public Task<IGraphActionResult> Today() =>
        !TryGetCompanyId(out var companyId)
            ? Unauthenticated()
            : ValidateInputModel(() => _services.GetTodayAsync(companyId).MapAsync(Resolve));

    /// <summary>The contractor's own attendances (mobile app).</summary>
    [Authorize(Roles = Contractor)]
    [Query("mine", typeof(List<AttendanceType>))]
    public Task<IGraphActionResult> Mine() =>
        !TryGetUserId(out var userId)
            ? Unauthenticated()
            : ValidateInputModel(() => _services.GetMineAsync(userId).MapAsync(Resolve));

    /// <summary>Registers a check-in/out captured on the phone (online or from the offline outbox).</summary>
    [Authorize(Roles = Contractor)]
    [Mutation("register", typeof(AttendanceType))]
    public Task<IGraphActionResult> Register(RegisterAttendanceInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        if (!Enum.IsDefined(typeof(AttendanceTypeEnum), input.Type))
            return BadInput("Invalid attendance type.");

        if (!DateTimeOffset.TryParse(input.CapturedAtDevice, CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal, out var capturedAt))
            return BadInput("Invalid capturedAtDevice; use ISO 8601.");

        var attendance = new Attendance
        {
            ClientId = input.ClientId,
            Company = new Companies { Id = companyId },
            User = new Users { Id = userId },
            Site = new Sites { Id = input.SiteId },
            Type = (AttendanceTypeEnum)input.Type,
            CapturedAtDevice = capturedAt.UtcDateTime,
            Latitude = input.Latitude,
            Longitude = input.Longitude,
            AccuracyMeters = input.AccuracyMeters is double accuracy ? (float)accuracy : null,
            IsMocked = input.IsMocked,
            PhotoKey = input.PhotoKey.Trim(),
            StatusSync = input.CapturedOffline ? SyncStatusTypeEnum.SYNCED_FROM_OFFLINE : SyncStatusTypeEnum.ONLINE
        };

        return ValidateInputModel(() => _services.RegisterAttendanceAsync(attendance, companyId).MapAsync(Resolve));
    }

    /// <summary>Accepts or rejects an attendance (web panel). Rejecting requires a comment.</summary>
    [Authorize(Roles = AdminOrSupervisor)]
    [Mutation("review", typeof(AttendanceType))]
    public Task<IGraphActionResult> Review(ReviewAttendanceInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        return ValidateInputModel(() => _services
            .ReviewAttendanceAsync(input.AttendanceId, companyId, userId, input.Accept,
                (short)input.VerificationMethod, input.Comment)
            .MapAsync(Resolve));
    }

    private Task<IGraphActionResult> Unauthenticated() =>
        Task.FromResult(Error("Unauthenticated.", ErrorCodes.Unauthenticated));

    private Task<IGraphActionResult> BadInput(string message) =>
        Task.FromResult(Error(message, ErrorCodes.BadUserInput));

    private bool TryGetCompanyId(out Guid companyId) =>
        Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out companyId);

    private bool TryGetUserId(out Guid userId)
    {
        var claim = HttpContext?.User?.FindFirst("user_id")
            ?? HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)
            ?? HttpContext?.User?.FindFirst("sub");
        return Guid.TryParse(claim?.Value, out userId);
    }
}
