using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.AuthType;

[GraphType(InputName = "LoginInput", PreventAutoInclusion = true)]
public sealed class LoginInput
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;

    /// <summary>Company code must match the X-Company-Code header.</summary>
    public string CompanyCode { get; set; } = string.Empty;
}
