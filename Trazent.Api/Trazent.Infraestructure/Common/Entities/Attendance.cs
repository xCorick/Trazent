using System;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Infraestructure.Common.Entities
{
    public class Attendance
    {
        public Guid Id { get; set; }
        public Guid ClientId { get; set; }
        public Companies Company { get; set; }
        public Users User { get; set; }
        public Sites Site { get; set; }
        public AttendanceTypeEnum Type { get; set; }
        public DateTime CapturedAtDevice { get; set; }
        public DateTime ReceivedAtServer { get; set; }
        public double Latitude { get; set; }
        public double Longitude { get; set; }
        public float? AccuracyMeters { get; set; }
        public float DistanceMeters { get; set; }
        public bool IsMocked { get; set; }
        public string PhotoKey { get; set; }

        /// <summary>Signed delivery URL built from PhotoKey when the record is read; never stored.</summary>
        public string? PhotoUrl { get; set; }

        public GeofenceStatusType GeofenceStatus { get; set; }
        public SyncStatusTypeEnum StatusSync { get; set; }
        public bool RequiresReview { get; set; }
        public ReviewStatusTypeEnum ReviewStatus { get; set; }
        public VerificationMethodTypeEnum? VerificationMethod { get; set; }
        public Guid? ReviewerId { get; set; }
        public string? ReviewerName { get; set; }
        public string? ReviewerComment { get; set; }
        public DateTime? ReviewedAt { get; set; }
    }
}
