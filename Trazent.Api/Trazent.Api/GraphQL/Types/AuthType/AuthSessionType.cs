using GraphQL.AspNet.Attributes;
using UserGraphType = Trazent.Api.GraphQL.Types.UsersType.UsersType;

namespace Trazent.Api.GraphQL.Types.AuthType;

[GraphType("AuthSession")]
public sealed class AuthSessionType
{
    public string AccessToken { get; set; } = string.Empty;
    public string RefreshToken { get; set; } = string.Empty;
    public bool MustChangePassword { get; set; }
    public UserGraphType User { get; set; } = new();
}
