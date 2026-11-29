using System.Security.Claims;
using AutoMapper;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.UsersType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("users")]
[Authorize]
public sealed class UsersController : AppControllerBase
{
    private readonly IUsersServices _services;

    public UsersController(IUsersServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    [Authorize(Roles = "0")]
    [Mutation("create", typeof(UserCreationResultType))]
    public Task<IGraphActionResult> Create(CreateUserInput input)
    {
        if (!TryGetCompanyId(out var companyId))
            return Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

        if (input.Role == RoleTypeEnum.CONTRACTOR)
            return Task.FromResult(Error(ErrorCodes.BadUserInput, ErrorCodes.BadUserInput));

        var user = new Users
        {
            Company = new Companies { Id = companyId },
            FullName = input.FullName.Trim(),
            Role = input.Role,
            Username = input.Email.Trim(),
            Email = input.Email.Trim(),
            PhoneNumber = input.PhoneNumber?.Trim(),
            Specialty = input.Specialty?.Trim()
        };

        return ValidateInputModel(() => _services.CreateUserAsync(user).MapAsync(Resolve));
    }

    [Authorize(Roles = "0")]
    [Query("list", typeof(List<UsersType>))]
    public Task<IGraphActionResult> List() =>
        !TryGetCompanyId(out var companyId)
            ? Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated))
            : ValidateInputModel(() => _services.GetUsersByCompany(companyId).MapAsync(Resolve));

    [Query("activeContractors", typeof(List<UsersType>))]
    public Task<IGraphActionResult> ActiveContractors() =>
        !TryGetCompanyId(out var companyId)
            ? Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated))
            : ValidateInputModel(() => _services
                .GetUsersByCompany(companyId, RoleTypeEnum.CONTRACTOR, StatusTypeEnum.ACTIVE)
                .MapAsync(Resolve));

    [Authorize(Roles = "0")]
    [Mutation("update", typeof(UsersType))]
    public async Task<IGraphActionResult> Update(UpdateUserInput input)
    {
        if (!TryGetCompanyId(out var companyId))
            return Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated);

        if (input.Id == Guid.Empty)
            return Error(ErrorCodes.BadUserInput, ErrorCodes.BadUserInput);

        return await ValidateInputModel(async () =>
        {
            var currentResult = await _services.GetUserById(input.Id, companyId);
            if (currentResult.Error is not null)
                return Resolve(currentResult);

            var current = currentResult.Data;
            if (current is null || current.Company.Id != companyId)
                return Error(ErrorCodes.NotFound, ErrorCodes.NotFound);

            if (input.Role.HasValue)
                current.Role = input.Role.Value;
            if (input.Status.HasValue)
                current.Status = input.Status.Value;
            if (input.FullName is not null)
                current.FullName = input.FullName.Trim();
            if (input.Email is not null)
            {
                current.Email = input.Email.Trim();
                current.Username = current.Email;
            }
            if (input.PhoneNumber is not null)
                current.PhoneNumber = input.PhoneNumber.Trim();
            if (input.Specialty is not null)
                current.Specialty = input.Specialty.Trim();

            current.Company = new Companies { Id = companyId };
            return await _services.UpdateUserByIdAsync(current).MapAsync(Resolve);
        });
    }

    private bool TryGetCompanyId(out Guid companyId) =>
        Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out companyId);
}
