using AutoMapper;
using Trazent.Api.GraphQL.Types.CompaniesType;
using Trazent.Api.GraphQL.Types.UsersType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Api.GraphQL.Mapping
{
    public class UsersMappingProfile : Profile
    {
        public UsersMappingProfile()
        {
            CreateMap<Users, UsersType>()
                .ForMember(destination => destination.CompanyId,
                    options => options.MapFrom(source => source.Company.Id))
                .ForMember(destination => destination.Specialty,
                    options => options.MapFrom(source => source.Specialty));

            CreateMap<UserCreationResult, UserCreationResultType>();
        }
    }
}
    
