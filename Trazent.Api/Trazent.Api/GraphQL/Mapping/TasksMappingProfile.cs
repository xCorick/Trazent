using AutoMapper;
using Trazent.Api.GraphQL.Types.TasksType;
using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Api.GraphQL.Mapping
{
    public class TasksMappingProfile : Profile
    {
        public TasksMappingProfile()
        {
            CreateMap<Tasks, TaskType>()
                .ForMember(destination => destination.SiteId,
                    options => options.MapFrom(source => source.Site.Id))
                .ForMember(destination => destination.SiteName,
                    options => options.MapFrom(source => source.Site.Name))
                .ForMember(destination => destination.SiteAddress,
                    options => options.MapFrom(source => source.Site.Address))
                .ForMember(destination => destination.Status,
                    options => options.MapFrom(source => (int)source.Status));
        }
    }
}
