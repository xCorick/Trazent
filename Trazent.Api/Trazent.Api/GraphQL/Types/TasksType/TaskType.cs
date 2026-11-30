using GraphQL.AspNet.Attributes;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Api.GraphQL.Types.TasksType;

/// <summary>Task as requested by the web and mobile TaskFields fragments.</summary>
[GraphType("Task")]
public sealed class TaskType
{
    public Guid Id { get; set; }
    public Guid SiteId { get; set; }
    public string SiteName { get; set; } = string.Empty;
    public string? SiteAddress { get; set; }
    public Guid AssignedToId { get; set; }
    public string? AssignedToName { get; set; }
    public Guid CreatedById { get; set; }
    public string? CreatedByName { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public DateTime? DueAt { get; set; }
    public TaskStatusTypeEnum Status { get; set; }
    public DateTime? CompletedAt { get; set; }
    public bool IsOverdue { get; set; }
    public int EvidenceCount { get; set; }
    public int PendingEvidences { get; set; }
    public int ApprovedEvidences { get; set; }
    public int RejectedEvidences { get; set; }
    public string? LastRejectionComment { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
