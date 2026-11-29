using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.CompaniesType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("companies")]
[Authorize(Roles = "0")]
public sealed class CompaniesController : AppControllerBase
{
    private readonly ICompaniesServices _services;

    public CompaniesController(ICompaniesServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    [Mutation("createCompany", typeof(CompaniesType))]
    public Task<IGraphActionResult> CreateCompany(CompaniesInputType company) =>
        ValidateInputModel(() =>
        {
            var model = Mapper.Map<Companies>(company);
            return _services.CreateCompanyAsync(model).MapAsync(Resolve);
        });

    [Query("mine", typeof(CompaniesType))]
    public Task<IGraphActionResult> Mine() =>
        !TryGetCompanyId(out var companyId)
            ? Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated))
            : ValidateInputModel(() => _services.GetCompanyById(companyId, null).MapAsync(Resolve));

    [Mutation("update", typeof(CompaniesType))]
    public Task<IGraphActionResult> Update(UpdateCompanyInput input)
    {
        if (!TryGetCompanyId(out var companyId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        return ValidateInputModel(() => _services
            .UpdateCompanyAsync(new Companies { Id = companyId, Name = input.Name! })
            .MapAsync(Resolve));
    }

    private bool TryGetCompanyId(out Guid companyId) =>
        Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out companyId);
}
