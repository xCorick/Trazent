using System.Net;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.Extensions.Options;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Implementations.Services;

public sealed class CloudinaryPhotoStorage : IPhotoStorage
{
    /// <summary>Largest photo accepted when registering (10 MB).</summary>
    public const long MaxBytes = 10 * 1024 * 1024;

    private readonly CloudinarySettings _settings;
    private readonly ITenantContext _tenant;
    private readonly Lazy<Cloudinary?> _cloudinary;

    public CloudinaryPhotoStorage(IOptions<CloudinarySettings> settings, ITenantContext tenant)
    {
        _settings = settings.Value;
        _tenant = tenant;
        _cloudinary = new Lazy<Cloudinary?>(() => _settings.IsConfigured
            ? new Cloudinary(new Account(_settings.CloudName, _settings.ApiKey, _settings.ApiSecret))
            : null);
    }

    public async Task<string?> ValidateAsync(UploadKind kind, string key)
    {
        var cloudinary = _cloudinary.Value;
        if (cloudinary is null)
            return "Cloudinary is not configured.";

        var prefix = $"trazent/{_tenant.CompanyCode}/{UploadsServices.FolderFor(kind)}/";
        if (string.IsNullOrWhiteSpace(key)
            || !key.StartsWith(prefix, StringComparison.Ordinal)
            || key.Length == prefix.Length
            || key.Contains(".."))
            return "The photo was not uploaded for this company.";

        var resource = await cloudinary.GetResourceAsync(new GetResourceParams(key)
        {
            Type = UploadsServices.DeliveryType,
            ResourceType = ResourceType.Image
        });

        if (resource.StatusCode == HttpStatusCode.NotFound)
            return "Photo not found in storage.";

        if (resource.Error is not null)
            throw new InvalidOperationException($"Cloudinary error: {resource.Error.Message}");

        if (resource.Bytes > MaxBytes)
            return "The photo exceeds the 10 MB limit.";

        return null;
    }

    public string? BuildUrl(string? key)
    {
        var cloudinary = _cloudinary.Value;
        if (cloudinary is null || string.IsNullOrWhiteSpace(key))
            return null;

        return cloudinary.Api.UrlImgUp
            .Type(UploadsServices.DeliveryType)
            .Secure(true)
            .Signed(true)
            .BuildUrl(key);
    }
}
