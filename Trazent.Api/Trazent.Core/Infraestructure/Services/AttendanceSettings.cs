namespace Trazent.Core.Infraestructure.Services;

/// <summary>Attendance options, read from the <c>Attendance</c> configuration section.</summary>
public sealed class AttendanceSettings
{
    public const string SectionName = "Attendance";

    /// <summary>IANA time zone that defines "today" for attendances.today (Attendance__TimeZone on Render).</summary>
    public string TimeZone { get; set; } = "America/Hermosillo";

    /// <summary>
    /// D-33: hours a check-in stays open (Attendance__OpenCheckInHours). Within the window the contractor
    /// cannot check in elsewhere and can check out; after it the check-in no longer blocks. Covers night
    /// shifts that cross midnight. The mobile app uses the same value (OPEN_ENTRY_MAX_HOURS).
    /// </summary>
    public int OpenCheckInHours { get; set; } = 16;
}
