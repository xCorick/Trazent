using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services;

public interface IDevicesServices
{
    Task<IResult<bool>> RegisterTokenAsync(Guid userId, string token, PlatformTypeEnum platform);
    Task<IResult<bool>> UnregisterTokenAsync(Guid userId, string token);
}
