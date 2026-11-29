using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.UsersType;

[GraphType(InputName = "CreateUserInput", PreventAutoInclusion = true)]
public sealed class CreateUserInput
{
    [Required]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Range(0, 2)]
    public int Role { get; set; }

    public string? PhoneNumber { get; set; }
    public string? Specialty { get; set; }
}
