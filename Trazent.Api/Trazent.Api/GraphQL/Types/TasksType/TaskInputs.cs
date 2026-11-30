using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Api.GraphQL.Types.TasksType;

[GraphType(InputName = "TaskFilterInput", PreventAutoInclusion = true)]
public sealed class TaskFilterInput
{
    public TaskStatusTypeEnum? Status { get; set; }
    public Guid? AssignedToId { get; set; }
}

[GraphType(InputName = "CreateTaskInput", PreventAutoInclusion = true)]
public sealed class CreateTaskInput
{
    [Required]
    public Guid SiteId { get; set; }

    [Required]
    public Guid AssignedToId { get; set; }

    [Required]
    public string Title { get; set; } = string.Empty;

    public string? Description { get; set; }

    /// <summary>Due date in ISO 8601 with time zone (contract: String).</summary>
    public string? DueAt { get; set; }
}

[GraphType(InputName = "ChangeTaskStatusInput", PreventAutoInclusion = true)]
public sealed class ChangeTaskStatusInput
{
    [Required]
    public Guid TaskId { get; set; }

    public TaskStatusTypeEnum Status { get; set; }
}
