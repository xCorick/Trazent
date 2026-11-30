namespace Trazent.Core.Infraestructure.Services;

/// <summary>Signed parameters the phone sends to Cloudinary for a direct upload.</summary>
public sealed class UploadSignature
{
    public string CloudName { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public long Timestamp { get; set; }
    public string Signature { get; set; } = string.Empty;
    public string Folder { get; set; } = string.Empty;
    public string PublicId { get; set; } = string.Empty;
    public string DeliveryType { get; set; } = string.Empty;
}
