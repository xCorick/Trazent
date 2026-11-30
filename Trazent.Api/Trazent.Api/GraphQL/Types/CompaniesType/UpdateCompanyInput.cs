using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.CompaniesType;

[GraphType(InputName = "UpdateCompanyInput", PreventAutoInclusion = true)]
public sealed class UpdateCompanyInput
{
    public string? Name { get; set; }
}
