using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Infraestructure.Repositories
{
    public interface IAttendancesRepository : IRepositoryBase
    {
        /// <summary>Registers the attendance; a repeated client_id returns the existing record id.</summary>
        Task<Guid> RegisterAttendanceAsync(Attendance attendance, int openCheckInHours);

        Task<List<Attendance>> GetAttendancesByCompanyAsync(
            Guid companyId, DateTime? from = null, DateTime? to = null, Guid? siteId = null, Guid? userId = null);

        Task<List<Attendance>> GetMyAttendancesAsync(Guid userId);

        Task<Attendance?> GetAttendanceByIdAsync(Guid id, Guid companyId, Guid? userId = null);

        Task ReviewAttendanceAsync(
            Guid id, Guid companyId, Guid reviewerId, ReviewStatusTypeEnum status,
            VerificationMethodTypeEnum verificationMethod, string? comment);

        /// <summary>TRUE when the client_id is already registered as an attendance or an evidence.</summary>
        Task<bool> ClientIdIsRegisteredAsync(Guid clientId);
    }
}
