using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.AuthType;

[GraphType(InputName = "LoginInput", PreventAutoInclusion = true)]
public sealed class LoginInput
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}
