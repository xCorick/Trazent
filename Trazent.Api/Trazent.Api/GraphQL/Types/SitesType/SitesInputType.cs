using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.SitesType;

[GraphType(InputName = "CreateSiteInput", PreventAutoInclusion = true)]
public sealed class CreateSiteInput
{
    [Required]
    public string Name { get; set; } = string.Empty;

    public string? Address { get; set; }

    public double Latitude { get; set; }
    public double Longitude { get; set; }

    [Range(1, int.MaxValue)]
    public int RadiusMeters { get; set; } = 100;
}
