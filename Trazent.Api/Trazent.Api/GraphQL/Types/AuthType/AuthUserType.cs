using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.AuthType;

[GraphType("User")]
public sealed class AuthUserType
{
    public Guid Id { get; set; }
    public Guid CompanyId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public int Role { get; set; }
    public int Status { get; set; }
    public string Email { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public string? Specialty { get; set; }
}
