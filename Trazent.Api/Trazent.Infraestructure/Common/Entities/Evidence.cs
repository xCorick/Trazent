using System;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Infraestructure.Common.Entities
{
    public class Evidence
    {
        public Guid Id { get; set; }
        public Guid ClientId { get; set; }
        public Companies Company { get; set; }
        public Tasks Task { get; set; }
        public Users User { get; set; }
        public string FileKey { get; set; }

        /// <summary>Signed delivery URL built from FileKey when the record is read; never stored.</summary>
        public string? FileUrl { get; set; }

        public string? Comment { get; set; }
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public DateTime CapturedAtDevice { get; set; }
        public DateTime UploadedAt { get; set; }
        public ReviewStatusTypeEnum ReviewStatus { get; set; }
        public Guid? ReviewerId { get; set; }
        public string? ReviewerName { get; set; }
        public string? ReviewerComment { get; set; }
        public DateTime? ReviewedAt { get; set; }
    }
}
