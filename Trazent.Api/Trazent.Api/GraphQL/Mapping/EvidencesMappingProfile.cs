using AutoMapper;
using Trazent.Api.GraphQL.Types.EvidencesType;
using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Api.GraphQL.Mapping
{
    public class EvidencesMappingProfile : Profile
    {
        public EvidencesMappingProfile()
        {
            CreateMap<Evidence, EvidenceType>()
                .ForMember(d => d.TaskId, o => o.MapFrom(s => s.Task.Id))
                .ForMember(d => d.TaskTitle, o => o.MapFrom(s => s.Task.Title))
                .ForMember(d => d.SiteId, o => o.MapFrom(s => s.Task.Site.Id))
                .ForMember(d => d.SiteName, o => o.MapFrom(s => s.Task.Site.Name))
                .ForMember(d => d.UserId, o => o.MapFrom(s => s.User.Id))
                .ForMember(d => d.UserName, o => o.MapFrom(s => s.User.FullName))
                .ForMember(d => d.ReviewStatus, o => o.MapFrom(s => (int)s.ReviewStatus));
        }
    }
}
