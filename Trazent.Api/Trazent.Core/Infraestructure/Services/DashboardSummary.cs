namespace Trazent.Core.Infraestructure.Services;

/// <summary>Counters shown on the web panel dashboard.</summary>
public sealed class DashboardSummary
{
    public int AttendancesToday { get; set; }
    public int InsideGeofence { get; set; }

    /// <summary>Flagged attendances not reviewed yet (D-14).</summary>
    public int RequiresReview { get; set; }

    /// <summary>All attendances pending review (D-27).</summary>
    public int PendingAttendances { get; set; }

    public int PendingEvidences { get; set; }
    public int ActiveTasks { get; set; }
}
