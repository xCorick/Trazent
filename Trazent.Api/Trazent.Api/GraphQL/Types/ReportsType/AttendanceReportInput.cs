using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.ReportsType;

[GraphType(InputName = "AttendanceReportInput", PreventAutoInclusion = true)]
public sealed class AttendanceReportInput
{
    /// <summary>First day, inclusive (YYYY-MM-DD).</summary>
    [Required]
    public string From { get; set; } = string.Empty;

    /// <summary>Last day, inclusive (YYYY-MM-DD).</summary>
    [Required]
    public string To { get; set; } = string.Empty;

    public Guid? SiteId { get; set; }

    public Guid? UserId { get; set; }
}
