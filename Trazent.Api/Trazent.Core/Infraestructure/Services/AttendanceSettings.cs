namespace Trazent.Core.Infraestructure.Services;

/// <summary>Attendance options, read from the <c>Attendance</c> configuration section.</summary>
public sealed class AttendanceSettings
{
    public const string SectionName = "Attendance";

    /// <summary>IANA time zone that defines "today" for attendances.today (Attendance__TimeZone on Render).</summary>
    public string TimeZone { get; set; } = "America/Hermosillo";
}
