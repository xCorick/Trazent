using AutoMapper;
using Trazent.Api.GraphQL.Types.AuthType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Api.GraphQL.Mapping;

public sealed class AuthMappingProfile : Profile
{
    public AuthMappingProfile()
    {
        CreateMap<AuthSession, AuthSessionType>();
        CreateMap<Users, AuthUserType>()
            .ForMember(destination => destination.CompanyId,
                options => options.MapFrom(source => source.Company.Id))
            .ForMember(destination => destination.Role,
                options => options.MapFrom(source => (int)source.Role))
            .ForMember(destination => destination.Status,
                options => options.MapFrom(source => (int)source.Status));
    }
}
