using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services;

public interface IEvidencesServices
{
    Task<IResult<Evidence>> RegisterEvidenceAsync(Evidence evidence, Guid companyId);
    Task<IResult<List<Evidence>>> GetEvidencesByCompanyAsync(Guid companyId, ReviewStatusTypeEnum? status = null, Guid? taskId = null);
    Task<IResult<List<Evidence>>> GetEvidencesByTaskAsync(Guid taskId, Guid companyId, Guid? userId = null);
    Task<IResult<Evidence>> ReviewEvidenceAsync(Guid id, Guid companyId, Guid reviewerId, bool approve, string? comment);
}
