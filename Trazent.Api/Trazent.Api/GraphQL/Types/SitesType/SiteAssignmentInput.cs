using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.SitesType;

[GraphType(InputName = "SiteAssignmentInput", PreventAutoInclusion = true)]
public sealed class SiteAssignmentInput
{
    [Required]
    public Guid SiteId { get; set; }

    [Required]
    public Guid UserId { get; set; }
}
