using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.AuthType;

[GraphType(InputName = "ChangePasswordInput", PreventAutoInclusion = true)]
public sealed class ChangePasswordInput
{
    public string Current { get; set; } = string.Empty;
    public string New { get; set; } = string.Empty;
}
