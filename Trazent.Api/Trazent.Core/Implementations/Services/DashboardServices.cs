using Microsoft.Extensions.Options;
using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Models;
using Trazent.Infraestructure.Models.Exceptions;

namespace Trazent.Core.Implementations.Services;

public sealed class DashboardServices : IDashboardServices
{
    private readonly IAppDbContext _dbContext;
    private readonly ICoreUnitRepositories _repositories;
    private readonly string _timeZone;

    public DashboardServices(
        IAppDbContext dbContext,
        ICoreUnitRepositories repositories,
        IOptions<AttendanceSettings> settings)
    {
        _dbContext = dbContext;
        _repositories = repositories;
        // Same time zone that defines "today" in attendances.today, so both screens agree.
        _timeZone = settings.Value.TimeZone;
    }

    #region GetSummaryAsync
    public async Task<IResult<DashboardSummary>> GetSummaryAsync(Guid companyId)
    {
        try
        {
            await _dbContext.EnsureConnectionAsync();
            _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
            return Result.Success(await _repositories.DashboardRepository.GetSummaryAsync(companyId, _timeZone));
        }
        catch (ApiException ex) { return Result.Failed<DashboardSummary>(ex.ToError()); }
    }
    #endregion
}
