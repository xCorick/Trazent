using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services;

public interface IDashboardServices
{
    Task<IResult<DashboardSummary>> GetSummaryAsync(Guid companyId);
}
