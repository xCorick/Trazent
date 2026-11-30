using AutoMapper;
using Trazent.Api.GraphQL.Types.DashboardType;
using Trazent.Core.Infraestructure.Services;

namespace Trazent.Api.GraphQL.Mapping
{
    public class DashboardMappingProfile : Profile
    {
        public DashboardMappingProfile()
        {
            CreateMap<DashboardSummary, DashboardSummaryType>();
        }
    }
}
