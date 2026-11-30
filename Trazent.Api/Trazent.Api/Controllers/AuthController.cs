using System.Security.Claims;
using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.AuthType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Extensions;
using Trazent.Infraestructure.Models;

namespace Trazent.Api.Controllers;

[GraphRoute("auth")]
public sealed class AuthController : AppControllerBase
{
    private readonly IAuthServices _services;

    public AuthController(IAuthServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    [AllowAnonymous]
    [Mutation("login", typeof(AuthSessionType))]
    public Task<IGraphActionResult> Login(LoginInput input) =>
        _services
            .LoginAsync(input.Email, input.Password, input.CompanyCode)
            .MapAsync(Resolve);

    [AllowAnonymous]
    [Mutation("refresh", typeof(AuthSessionType))]
    public Task<IGraphActionResult> Refresh(string refreshToken) =>
        _services
            .RefreshAsync(refreshToken)
            .MapAsync(Resolve);

    [Authorize]
    [Mutation("logout", typeof(bool))]
    public Task<IGraphActionResult> Logout()
    {
        var refreshTokenHash = HttpContext?.User?.FindFirst("refresh_token_hash")?.Value;
        return _services.LogoutAsync(refreshTokenHash, MustChangePassword).MapAsync(ResolveBoolean);
    }

    [Authorize]
    [Mutation("logoutAll", typeof(bool))]
    public Task<IGraphActionResult> LogoutAll()
    {
        var userId = GetGuidClaim("user_id");
        return _services.LogoutAllAsync(userId, MustChangePassword).MapAsync(ResolveBoolean);
    }

    [Authorize]
    [Mutation("changePassword", typeof(bool))]
    public Task<IGraphActionResult> ChangePassword(ChangePasswordInput input)
    {
        var userId = GetGuidClaim("user_id");
        var companyId = GetGuidClaim("company_id");
        return _services
            .ChangePasswordAsync(userId, companyId, input.Current, input.New)
            .MapAsync(ResolveBoolean);
    }

    private IGraphActionResult ResolveBoolean(IResult<bool> result)
    {
        if (result.Error is not null)
        {
            var errorCode = result.Error.Code ?? ErrorCodes.InternalServerError;
            return Error(errorCode, errorCode);
        }

        return Ok(result.Data);
    }

    private Guid GetGuidClaim(string claimType)
    {
        var claim = HttpContext?.User?.FindFirst(claimType);
        if (claim is null && claimType == "user_id")
            claim = HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)
                ?? HttpContext?.User?.FindFirst("sub");

        if (claim is not null && Guid.TryParse(claim.Value, out var value))
            return value;

        return Guid.Empty;
    }
}
