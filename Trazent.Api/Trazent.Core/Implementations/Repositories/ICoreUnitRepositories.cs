using System;
using System.Collections.Generic;
using System.Text;
using Trazent.Api.Core.Infraestructure.Repositories;
using Trazent.Core.Infraestructure.Repositories;

namespace Trazent.Api.Core.Implementations.Repositories
{
    public interface ICoreUnitRepositories : IRepositoryBase
    {
        ICompaniesRepository CompaniesRepository { get; }
        IUsersRepository UsersRepository { get; }
        ISitesRepository SitesRepository { get; }
        IContractorsRepository ContractorsRepository { get; }
        ITasksRepository TasksRepository { get; }
        IAttendancesRepository AttendancesRepository { get; }
        IEvidencesRepository EvidencesRepository { get; }
        IDashboardRepository DashboardRepository { get; }
        IDevicesRepository DevicesRepository { get; }
    }
}
