using AutoMapper;
using Trazent.Api.GraphQL.Types.UploadsType;
using Trazent.Core.Infraestructure.Services;

namespace Trazent.Api.GraphQL.Mapping
{
    public class UploadsMappingProfile : Profile
    {
        public UploadsMappingProfile()
        {
            CreateMap<UploadSignature, UploadSignatureType>()
                .ForMember(destination => destination.Timestamp,
                    options => options.MapFrom(source => (int)source.Timestamp));
        }
    }
}
