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
                .ForMember(d => d.Type, o => o.MapFrom(s => (int)s.Type))
                .ForMember(d => d.GeofenceStatus, o => o.MapFrom(s => (int)s.GeofenceStatus))
                .ForMember(d => d.SyncStatus, o => o.MapFrom(s => (int)s.StatusSync))
                .ForMember(d => d.ReviewStatus, o => o.MapFrom(s => (int)s.ReviewStatus))
                .ForMember(d => d.VerificationMethod, o => o.MapFrom(s => (int?)s.VerificationMethod));
        }
    }
}
