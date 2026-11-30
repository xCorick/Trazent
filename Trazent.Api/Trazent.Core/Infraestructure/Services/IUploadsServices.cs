using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services;

public interface IUploadsServices
{
    Task<IResult<UploadSignature>> CreateSignatureAsync(UploadKind kind, Guid clientId);
}
