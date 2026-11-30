using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.SitesType;

[GraphType(InputName = "UpdateSiteInput", PreventAutoInclusion = true)]
public sealed class UpdateSiteInput
{
    [Required]
    public Guid Id { get; set; }

    public string? Name { get; set; }
    public string? Address { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }

    [Range(1, int.MaxValue)]
    public int? RadiusMeters { get; set; }

    public bool? IsActive { get; set; }
}
