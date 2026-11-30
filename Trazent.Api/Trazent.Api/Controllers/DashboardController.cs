using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.DashboardType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("dashboard")]
public sealed class DashboardController : AppControllerBase
{
    private readonly IDashboardServices _services;

    public DashboardController(IDashboardServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    /// <summary>Counters for the web panel home screen.</summary>
    [Authorize(Roles = "0,1")]
    [Query("summary", typeof(DashboardSummaryType))]
    public Task<IGraphActionResult> Summary() =>
        !Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out var companyId)
            ? Task.FromResult(Error("Unauthenticated.", ErrorCodes.Unauthenticated))
            : ValidateInputModel(() => _services.GetSummaryAsync(companyId).MapAsync(Resolve));
}
