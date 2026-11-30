using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.DashboardType;

[GraphType("DashboardSummary")]
public sealed class DashboardSummaryType
{
    /// <summary>Attendances received today.</summary>
    public int AttendancesToday { get; set; }

    /// <summary>Today's attendances inside the geofence.</summary>
    public int InsideGeofence { get; set; }

    /// <summary>Flagged attendances not reviewed yet (D-14).</summary>
    public int RequiresReview { get; set; }

    /// <summary>All attendances pending review (D-27).</summary>
    public int PendingAttendances { get; set; }

    public int PendingEvidences { get; set; }

    /// <summary>Tasks pending or in progress.</summary>
    public int ActiveTasks { get; set; }
}
