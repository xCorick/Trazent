using AutoMapper;
using Trazent.Api.GraphQL.Types.AttendancesType;
using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Api.GraphQL.Mapping
{
    public class AttendancesMappingProfile : Profile
    {
        public AttendancesMappingProfile()
        {
            CreateMap<Attendance, AttendanceType>()
                .ForMember(d => d.UserId, o => o.MapFrom(s => s.User.Id))
                .ForMember(d => d.UserName, o => o.MapFrom(s => s.User.FullName))
                .ForMember(d => d.SiteId, o => o.MapFrom(s => s.Site.Id))
                .ForMember(d => d.SiteName, o => o.MapFrom(s => s.Site.Name))
                .ForMember(d => d.SyncStatus, o => o.MapFrom(s => s.StatusSync));
        }
    }
}
