using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Api.GraphQL.Types.UploadsType;

[GraphType(InputName = "UploadSignatureInput", PreventAutoInclusion = true)]
public sealed class UploadSignatureInput
{
    public UploadKind Kind { get; set; }

    /// <summary>UUID generated on the phone for the capture; it becomes the photo's public_id.</summary>
    [Required]
    public Guid ClientId { get; set; }
}

[GraphType("UploadSignature")]
public sealed class UploadSignatureType
{
    public string CloudName { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Unix seconds; Cloudinary accepts the signature for 1 hour.</summary>
    public int Timestamp { get; set; }

    public string Signature { get; set; } = string.Empty;
    public string Folder { get; set; } = string.Empty;
    public string PublicId { get; set; } = string.Empty;
    public string DeliveryType { get; set; } = string.Empty;
}
