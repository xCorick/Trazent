using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;

namespace Trazent.Api.GraphQL.Types.EvidencesType;

/// <summary>
/// Evidence as the web and mobile EvidenceFields fragments request it: reviewStatus as Int (D-08)
/// and a flat review (D-20). fileUrl is a signed delivery URL; the photo itself is private.
/// </summary>
[GraphType("Evidence")]
public sealed class EvidenceType
{
    public Guid Id { get; set; }
    public Guid ClientId { get; set; }
    public Guid TaskId { get; set; }
    public string TaskTitle { get; set; } = string.Empty;
    public Guid SiteId { get; set; }
    public string SiteName { get; set; } = string.Empty;
    public Guid UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string? FileUrl { get; set; }
    public string? Comment { get; set; }
    public DateTime CapturedAtDevice { get; set; }
    public DateTime UploadedAt { get; set; }
    public int ReviewStatus { get; set; }
    public string? ReviewerName { get; set; }
    public string? ReviewerComment { get; set; }
    public DateTime? ReviewedAt { get; set; }
}

[GraphType(InputName = "EvidenceFilterInput", PreventAutoInclusion = true)]
public sealed class EvidenceFilterInput
{
    /// <summary>Review status: 0 pending, 1 approved, 2 rejected.</summary>
    public int? Status { get; set; }

    public Guid? TaskId { get; set; }
}

[GraphType(InputName = "RegisterEvidenceInput", PreventAutoInclusion = true)]
public sealed class RegisterEvidenceInput
{
    /// <summary>UUID generated on the phone; makes retries idempotent.</summary>
    [Required]
    public Guid ClientId { get; set; }

    [Required]
    public Guid TaskId { get; set; }

    /// <summary>Cloudinary public_id returned by the upload.</summary>
    [Required]
    public string FileKey { get; set; } = string.Empty;

    public string? Comment { get; set; }

    /// <summary>Device time in ISO 8601 with time zone.</summary>
    [Required]
    public string CapturedAtDevice { get; set; } = string.Empty;
}

[GraphType(InputName = "ReviewEvidenceInput", PreventAutoInclusion = true)]
public sealed class ReviewEvidenceInput
{
    [Required]
    public Guid EvidenceId { get; set; }

    public bool Approve { get; set; }

    /// <summary>Required when rejecting.</summary>
    public string? Comment { get; set; }
}
