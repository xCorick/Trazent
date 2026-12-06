namespace Trazent.Core.Infraestructure.Services;

/// <summary>
/// Tells connected clients (web panel and mobile app) that something changed, so they refetch it with the
/// GraphQL queries they already use, under their own permissions. Only ids travel, never data.
/// Implemented with SignalR in Trazent.Api, so services don't depend on it. Implementations never throw,
/// and services call them only after the transaction is committed.
/// </summary>
public interface IRealtimeNotifier
{
    /// <summary>Every connection of the company.</summary>
    Task ToCompanyAsync(RealtimeEvent realtimeEvent);

    /// <summary>Administrators and supervisors of the company.</summary>
    Task ToStaffAsync(RealtimeEvent realtimeEvent);

    /// <summary>The affected user (all their phones and tabs) plus administrators and supervisors.</summary>
    Task ToUserAndStaffAsync(Guid userId, RealtimeEvent realtimeEvent);
}

/// <param name="Entity">site, siteAssignment, task, evidence, attendance or user (<see cref="RealtimeEntities"/>).</param>
/// <param name="Action">created, updated, statusChanged, reviewed, assigned or unassigned (<see cref="RealtimeActions"/>).</param>
/// <param name="Id">Id of the entity that changed.</param>
/// <param name="UserId">Contractor affected by the change, if any.</param>
public sealed record RealtimeEvent(
    string Entity, string Action, Guid Id, Guid? SiteId = null, Guid? TaskId = null, Guid? UserId = null);

public static class RealtimeEntities
{
    public const string Site = "site";
    public const string SiteAssignment = "siteAssignment";
    public const string Task = "task";
    public const string Evidence = "evidence";
    public const string Attendance = "attendance";
    public const string User = "user";
}

public static class RealtimeActions
{
    public const string Created = "created";
    public const string Updated = "updated";
    public const string StatusChanged = "statusChanged";
    public const string Reviewed = "reviewed";
    public const string Assigned = "assigned";
    public const string Unassigned = "unassigned";
}
