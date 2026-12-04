using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.DevicesType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Extensions;
using Trazent.Infraestructure.Models;

namespace Trazent.Api.Controllers;

[GraphRoute("devices")]
public sealed class DevicesController : AppControllerBase
{
    private readonly IDevicesServices _services;

    public DevicesController(IDevicesServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    /// <summary>Saves the phone's push token after login (any role).</summary>
    [Authorize]
    [Mutation("registerToken", typeof(bool))]
    public Task<IGraphActionResult> RegisterToken(RegisterDeviceTokenInput input) =>
        !TryGetUserId(out var userId)
            ? Unauthenticated()
            : ValidateInputModel(() => _services
                .RegisterTokenAsync(userId, input.Token, input.Platform)
                .MapAsync(ResolveBoolean));

    /// <summary>
    /// Deletes the phone's push token; the app calls it before auth.logout. It works even with a temporary
    /// password (D-25), so a user who logs out before changing it doesn't keep receiving notifications.
    /// </summary>
    [Authorize]
    [Mutation("unregisterToken", typeof(bool))]
    public Task<IGraphActionResult> UnregisterToken(string token)
    {
        if (!TryGetUserId(out var userId))
            return Unauthenticated();
        if (!ModelState.IsValid)
            return Task.FromResult(BadRequest(ModelState));

        return _services.UnregisterTokenAsync(userId, token).MapAsync(ResolveBoolean);
    }

    private IGraphActionResult ResolveBoolean(IResult<bool> result) =>
        result.Error is not null
            ? Error(result.Error.Description, result.Error.Code ?? ErrorCodes.InternalServerError)
            : Ok(result.Data);

    private Task<IGraphActionResult> Unauthenticated() =>
        Task.FromResult(Error("Unauthenticated.", ErrorCodes.Unauthenticated));

    private bool TryGetUserId(out Guid userId) =>
        Guid.TryParse(HttpContext?.User?.FindFirst("user_id")?.Value, out userId);
}
