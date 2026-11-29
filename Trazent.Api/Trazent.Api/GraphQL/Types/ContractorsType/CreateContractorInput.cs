using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.ContractorsType;

[GraphType(InputName = "CreateContractorInput", PreventAutoInclusion = true)]
public sealed class CreateContractorInput
{
    [Required]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    public string? PhoneNumber { get; set; }
    public string? Specialty { get; set; }
}
