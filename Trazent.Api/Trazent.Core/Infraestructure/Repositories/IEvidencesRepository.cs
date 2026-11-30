using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Infraestructure.Repositories
{
    public interface IEvidencesRepository : IRepositoryBase
    {
        /// <summary>Registers the evidence; a repeated client_id returns the existing record id.</summary>
        Task<Guid> RegisterEvidenceAsync(Evidence evidence);

        Task<List<Evidence>> GetEvidencesByCompanyAsync(Guid companyId, ReviewStatusTypeEnum? status = null, Guid? taskId = null);

        /// <summary>userId limits it to tasks assigned to that user.</summary>
        Task<List<Evidence>> GetEvidencesByTaskAsync(Guid taskId, Guid companyId, Guid? userId = null);

        Task<Evidence?> GetEvidenceByIdAsync(Guid id, Guid companyId, Guid? userId = null);

        Task ReviewEvidenceAsync(Guid id, Guid companyId, Guid reviewerId, ReviewStatusTypeEnum status, string? comment);
    }
}
