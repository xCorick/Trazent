using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.ContractorsType;
using Trazent.Api.GraphQL.Types.UsersType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("contractors")]
[Authorize(Roles = "0")]
public sealed class ContractorsController : AppControllerBase
{
    private readonly IUsersServices _usersServices;

    public ContractorsController(IUsersServices usersServices, IMapper mapper) : base(mapper)
    {
        _usersServices = usersServices;
    }

    [Mutation("create", typeof(UserCreationResultType))]
    public Task<IGraphActionResult> Create(CreateContractorInput input)
    {
        if (!Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out var companyId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        var user = new Users
        {
            Company = new Companies { Id = companyId },
            FullName = input.FullName.Trim(),
            Role = RoleTypeEnum.CONTRACTOR,
            Username = input.Email.Trim(),
            Email = input.Email.Trim(),
            PhoneNumber = input.PhoneNumber?.Trim(),
            Specialty = input.Specialty?.Trim()
        };

        return ValidateInputModel(() => _usersServices.CreateUserAsync(user).MapAsync(Resolve));
    }
}
