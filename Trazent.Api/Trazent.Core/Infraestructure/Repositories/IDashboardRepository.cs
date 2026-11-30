using Trazent.Core.Infraestructure.Services;

namespace Trazent.Core.Infraestructure.Repositories
{
    public interface IDashboardRepository : IRepositoryBase
    {
        Task<DashboardSummary> GetSummaryAsync(Guid companyId, string timeZone);
    }
}
