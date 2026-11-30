using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services;

public interface IAttendancesServices
{
    Task<IResult<Attendance>> RegisterAttendanceAsync(Attendance attendance, Guid companyId);
    Task<IResult<List<Attendance>>> GetTodayAsync(Guid companyId);
    Task<IResult<List<Attendance>>> GetMineAsync(Guid userId);
    Task<IResult<Attendance>> ReviewAttendanceAsync(
        Guid id, Guid companyId, Guid reviewerId, bool accept, short verificationMethod, string? comment);
}
