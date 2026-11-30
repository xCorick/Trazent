namespace Trazent.Core.Infraestructure.Services;

/// <summary>
/// Cloudinary credentials, read from the <c>Cloudinary</c> configuration section
/// (<c>Cloudinary__CloudName</c>, <c>Cloudinary__ApiKey</c>, <c>Cloudinary__ApiSecret</c> on Render).
/// </summary>
public sealed class CloudinarySettings
{
    public const string SectionName = "Cloudinary";

    public string CloudName { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public string ApiSecret { get; set; } = string.Empty;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(CloudName)
        && !string.IsNullOrWhiteSpace(ApiKey)
        && !string.IsNullOrWhiteSpace(ApiSecret);
}
