using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Infraestructure.Repositories
{
    public interface IDevicesRepository : IRepositoryBase
    {
        /// <summary>Saves the phone's push token; if it already exists, it's reassigned to this user.</summary>
        Task<Guid> RegisterDeviceTokenAsync(Guid userId, string token, PlatformTypeEnum platform);

        /// <summary>Deletes the token; with <paramref name="userId"/>, only if it belongs to that user.</summary>
        Task<bool> DeleteDeviceTokenAsync(string token, Guid? userId = null);

        /// <summary>The push tokens of an active user, most recently seen first.</summary>
        Task<List<string>> GetDeviceTokensByUserAsync(Guid userId);
    }
}
