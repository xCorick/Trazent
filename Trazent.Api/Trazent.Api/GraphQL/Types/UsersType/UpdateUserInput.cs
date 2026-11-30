using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Api.GraphQL.Types.UsersType;

[GraphType(InputName = "UpdateUserInput", PreventAutoInclusion = true)]
public sealed class UpdateUserInput
{
    [Required]
    public Guid Id { get; set; }

    public string? FullName { get; set; }

    [EmailAddress]
    public string? Email { get; set; }

    public RoleTypeEnum? Role { get; set; }

    public string? PhoneNumber { get; set; }
    public string? Specialty { get; set; }

    public StatusTypeEnum? Status { get; set; }
}
