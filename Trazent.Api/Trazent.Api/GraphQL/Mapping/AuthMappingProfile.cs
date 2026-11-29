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
    }
}
