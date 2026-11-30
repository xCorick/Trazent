using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Infraestructure.Services;

/// <summary>Checks uploaded photos and builds their private delivery URLs (Cloudinary).</summary>
public interface IPhotoStorage
{
    /// <summary>
    /// Checks the photo was uploaded through a signature for this company and kind: it must live under
    /// <c>trazent/&lt;company code&gt;/&lt;attendances|evidences&gt;/</c>, exist as a private image and not
    /// exceed the size limit. Returns null when valid, otherwise the error message.
    /// </summary>
    Task<string?> ValidateAsync(UploadKind kind, string key);

    /// <summary>Signed delivery URL for a stored key; null when the key is empty or storage isn't configured.</summary>
    string? BuildUrl(string? key);
}
