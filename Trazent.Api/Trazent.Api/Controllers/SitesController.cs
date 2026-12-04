using System.Security.Claims;
using AutoMapper;
using GraphQL.AspNet;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.SitesType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Extensions;
using Trazent.Infraestructure.Models;

namespace Trazent.Api.Controllers;

[GraphRoute("sites")]
[Authorize]
public sealed class SitesController : AppControllerBase
{
    private readonly ISitesServices _services;

    public SitesController(ISitesServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    [Query("active", typeof(List<SitesType>))]
    public Task<IGraphActionResult> Active()
    {
        if (!TryGetCompanyId(out var companyId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        //// <summary>
        ///  Administrators and supervisors can view all active sites, while contractors can only view the sites assigned to them.
        ///  </summary>
        if (!User.IsInRole("2"))
            return ValidateInputModel(() => _services.GetSitesByCompanyAsync(companyId, true).MapAsync(Resolve));

        if (!TryGetUserId(out var userId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        return ValidateInputModel(() => _services.GetSitesByUserAsync(userId).MapAsync(Resolve));
    }

    [Authorize(Roles = "0")]
    [Query("list", typeof(List<SitesType>))]
    public Task<IGraphActionResult> List() =>
        !TryGetCompanyId(out var companyId)
            ? Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated))
            : ValidateInputModel(() => _services.GetSitesByCompanyAsync(companyId).MapAsync(Resolve));

    [Authorize(Roles = "0")]
    [Mutation("create", typeof(SitesType))]
    public Task<IGraphActionResult> Create(CreateSiteInput input)
    {
        if (!TryGetCompanyId(out var companyId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        var site = new Sites
        {
            Company = new Companies { Id = companyId },
            Name = input.Name.Trim(),
            Address = input.Address ?? string.Empty,
            Latitude = input.Latitude,
            Longitude = input.Longitude,
            RadiusMeters = input.RadiusMeters
        };

        return ValidateInputModel(() => _services.CreateSiteAsync(site).MapAsync(Resolve));
    }

    [Authorize(Roles = "0")]
    [Mutation("update", typeof(SitesType))]
    public async Task<IGraphActionResult> Update(UpdateSiteInput input)
    {
        if (!TryGetCompanyId(out var companyId))
            return Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated);
        if (input.Id == Guid.Empty)
            return Error(ErrorCodes.BadUserInput, ErrorCodes.BadUserInput);

        return await ValidateInputModel(async () =>
        {
            var currentResult = await _services.GetSiteByIdAsync(input.Id, companyId);
            if (currentResult.Error is not null)
                return Resolve(currentResult);

            var current = currentResult.Data;
            if (current is null)
                return Error(ErrorCodes.NotFound, ErrorCodes.NotFound);

            if (input.Name is not null)
                current.Name = input.Name.Trim();
            if (input.Address is not null)
                current.Address = input.Address;
            if (input.Latitude.HasValue)
                current.Latitude = input.Latitude.Value;
            if (input.Longitude.HasValue)
                current.Longitude = input.Longitude.Value;
            if (input.RadiusMeters.HasValue)
                current.RadiusMeters = input.RadiusMeters.Value;
            current.Company = new Companies { Id = companyId };

            var updateResult = await _services.UpdateSiteAsync(current);
            if (updateResult.Error is not null || !input.IsActive.HasValue
                || input.IsActive.Value == current.IsActive)
                return Resolve(updateResult);

            return await _services.ChangeSiteStatusByIdAsync(input.Id).MapAsync(Resolve);
        });
    }

    [Authorize(Roles = "0")]
    [Query("assignments", typeof(List<SiteAssignmentType>))]
    public Task<IGraphActionResult> Assignments(GraphId siteId)
    {
        if (!TryGetCompanyId(out var companyId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));
        if (!Guid.TryParse(siteId.Value, out var id))
            return Task.FromResult(Error("Invalid site identifier.", ErrorCodes.BadUserInput));

        return ValidateInputModel(() => _services.GetSiteAssignmentsBySiteAsync(id, companyId).MapAsync(Resolve));
    }

    /// <summary>Assigns the contractor to the site. Returns true; assigning twice is not an error.</summary>
    [Authorize(Roles = "0")]
    [Mutation("assign", typeof(bool))]
    public Task<IGraphActionResult> Assign(SiteAssignmentInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var assignedById))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        return ValidateInputModel(() => _services
            .AssignUserToSiteAsync(input.SiteId, input.UserId, assignedById, companyId)
            .MapAsync(ResolveBoolean));
    }

    /// <summary>Removes the assignment. Returns false when the contractor wasn't assigned to the site.</summary>
    [Authorize(Roles = "0")]
    [Mutation("unassign", typeof(bool))]
    public Task<IGraphActionResult> Unassign(SiteAssignmentInput input) =>
        !TryGetCompanyId(out var companyId)
            ? Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated))
            : ValidateInputModel(() => _services
                .UnassignUserFromSiteAsync(input.SiteId, input.UserId, companyId)
                .MapAsync(ResolveBoolean));

    private IGraphActionResult ResolveBoolean(IResult<bool> result) =>
        result.Error is not null
            ? Error(result.Error.Description, result.Error.Code ?? ErrorCodes.InternalServerError)
            : Ok(result.Data);

    private bool TryGetCompanyId(out Guid companyId) =>
        Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out companyId);

    private bool TryGetUserId(out Guid userId)
    {
        var claim = HttpContext?.User?.FindFirst("user_id")
            ?? HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)
            ?? HttpContext?.User?.FindFirst("sub");
        return Guid.TryParse(claim?.Value, out userId);
    }
}
