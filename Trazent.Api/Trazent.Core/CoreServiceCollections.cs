using Microsoft.Extensions.DependencyInjection;
using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.Core.Implementations.Services;
using Trazent.Api.Core.Infraestructure.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Implementations.Repositories;
using Trazent.Core.Implementations.Repositories.Tasks;
using Trazent.Core.Implementations.Repositories.Attendances;
using Trazent.Core.Implementations.Repositories.Evidences;
using Trazent.Core.Implementations.Repositories.Dashboard;
using Trazent.Core.Implementations.Repositories.Devices;
using Trazent.Core.Implementations.Services;
using Trazent.Core.Infraestructure.Repositories;
using Trazent.Core.Infraestructure.Services;

namespace Trazent.Core;

public static class CoreServiceCollections
{
    public static void RegisterCoreServices(this IServiceCollection services)
    {
        RegisterRepositories(services);
        RegisterServices(services);
    }

    private static void RegisterRepositories(this IServiceCollection services)
    {
        services.AddScoped<IAppDbContext, AppDbContext>();
        services.AddScoped<ICoreUnitRepositories, CoreUnitRepositories>();
        services.AddScoped<IAuthRepository, AuthRepository>();
        services.AddScoped<ICompaniesRepository, CompaniesRepository>();
        services.AddScoped<IUsersRepository, UsersRepository>();
        services.AddScoped<ISitesRepository, SitesRepository>();
        services.AddScoped<IContractorsRepository, ContractorsRepository>();
        services.AddScoped<ITasksRepository, TasksRepository>();
        services.AddScoped<IAttendancesRepository, AttendancesRepository>();
        services.AddScoped<IEvidencesRepository, EvidencesRepository>();
        services.AddScoped<IDashboardRepository, DashboardRepository>();
        services.AddScoped<IDevicesRepository, DevicesRepository>();
    }

    private static void RegisterServices(this IServiceCollection services)
    {
        services.AddScoped<ICompaniesServices, CompaniesServices>();
        services.AddScoped<IUsersServices, UsersServices>();
        services.AddScoped<ISitesServices, SitesServices>();
        services.AddScoped<IContractorsServices, ContractorsServices>();
        services.AddScoped<IAuthServices, AuthServices>();
        services.AddScoped<ITasksServices, TasksServices>();
        services.AddScoped<IUploadsServices, UploadsServices>();
        services.AddScoped<IPhotoStorage, CloudinaryPhotoStorage>();
        services.AddScoped<IAttendancesServices, AttendancesServices>();
        services.AddScoped<IEvidencesServices, EvidencesServices>();
        services.AddScoped<IDashboardServices, DashboardServices>();
        services.AddScoped<IDevicesServices, DevicesServices>();
    }
}
