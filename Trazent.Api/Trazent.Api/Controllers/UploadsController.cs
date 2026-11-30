using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.UploadsType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("uploads")]
public sealed class UploadsController : AppControllerBase
{
    private readonly IUploadsServices _services;

    public UploadsController(IUploadsServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    /// <summary>
    /// Signs a direct upload to Cloudinary for an attendance or evidence photo.
    /// Only contractors capture photos (mobile app).
    /// </summary>
    [Authorize(Roles = "2")]
    [Mutation("createSignature", typeof(UploadSignatureType))]
    public Task<IGraphActionResult> CreateSignature(UploadSignatureInput input) =>
        ValidateInputModel(() => _services.CreateSignatureAsync(input.Kind, input.ClientId).MapAsync(Resolve));
}
