using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Api.GraphQL.Types.AttendancesType;

[GraphType("Attendance")]
public sealed class AttendanceType
{
    public Guid Id { get; set; }
    public Guid ClientId { get; set; }
    public Guid UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public Guid SiteId { get; set; }
    public string SiteName { get; set; } = string.Empty;
    public AttendanceTypeEnum Type { get; set; }
    public DateTime CapturedAtDevice { get; set; }
    public DateTime ReceivedAtServer { get; set; }
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public double? AccuracyMeters { get; set; }
    public double DistanceMeters { get; set; }
    public bool IsMocked { get; set; }
    public string? PhotoUrl { get; set; }
    public GeofenceStatusType GeofenceStatus { get; set; }
    public SyncStatusTypeEnum SyncStatus { get; set; }
    public bool RequiresReview { get; set; }
    public ReviewStatusTypeEnum ReviewStatus { get; set; }
    public VerificationMethodTypeEnum? VerificationMethod { get; set; }
    public string? ReviewerName { get; set; }
    public string? ReviewerComment { get; set; }
    public DateTime? ReviewedAt { get; set; }
}

[GraphType(InputName = "RegisterAttendanceInput", PreventAutoInclusion = true)]
public sealed class RegisterAttendanceInput
{
    /// <summary>UUID generated on the phone; makes retries idempotent.</summary>
    [Required]
    public Guid ClientId { get; set; }

    [Required]
    public Guid SiteId { get; set; }

    public AttendanceTypeEnum Type { get; set; }

    /// <summary>Device time in ISO 8601 with time zone.</summary>
    [Required]
    public string CapturedAtDevice { get; set; } = string.Empty;

    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public double? AccuracyMeters { get; set; }
    public bool IsMocked { get; set; }

    /// <summary>Cloudinary public_id returned by the upload.</summary>
    [Required]
    public string PhotoKey { get; set; } = string.Empty;

    /// <summary>TRUE when captured without network and sent later from the outbox.</summary>
    public bool CapturedOffline { get; set; }
}

[GraphType(InputName = "ReviewAttendanceInput", PreventAutoInclusion = true)]
public sealed class ReviewAttendanceInput
{
    [Required]
    public Guid AttendanceId { get; set; }

    public bool Accept { get; set; }

    public VerificationMethodTypeEnum VerificationMethod { get; set; }

    /// <summary>Required when rejecting.</summary>
    public string? Comment { get; set; }
}
