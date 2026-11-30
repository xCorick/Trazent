using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.UsersType;

[GraphType("UserCreationResult")]
public sealed class UserCreationResultType
{
    public UsersType User { get; set; } = new();
    public string TemporaryPassword { get; set; } = string.Empty;
}
