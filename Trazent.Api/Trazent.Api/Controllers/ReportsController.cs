using System.Globalization;
using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.AttendancesType;
using Trazent.Api.GraphQL.Types.ReportsType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("reports")]
public sealed class ReportsController : AppControllerBase
{
    private const string DateFormat = "yyyy-MM-dd";

    private readonly IAttendancesServices _attendances;

    public ReportsController(IAttendancesServices attendances, IMapper mapper) : base(mapper)
    {
        _attendances = attendances;
    }

    /// <summary>Attendances between two days (both inclusive), optionally by site and contractor (web panel).</summary>
    [Authorize(Roles = "0,1")]
    [Query("attendance", typeof(List<AttendanceType>))]
    public Task<IGraphActionResult> Attendance(AttendanceReportInput filter)
    {
        if (!Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out var companyId))
            return Task.FromResult(Error("Unauthenticated.", ErrorCodes.Unauthenticated));

        if (!TryParseDate(filter.From, out var from) || !TryParseDate(filter.To, out var to))
            return Task.FromResult(Error("Use dates in YYYY-MM-DD format.", ErrorCodes.BadUserInput));

        return ValidateInputModel(() => _attendances
            .GetReportAsync(companyId, from, to, filter.SiteId, filter.UserId)
            .MapAsync(Resolve));
    }

    private static bool TryParseDate(string? value, out DateOnly date) =>
        DateOnly.TryParseExact(value?.Trim(), DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out date);
}
