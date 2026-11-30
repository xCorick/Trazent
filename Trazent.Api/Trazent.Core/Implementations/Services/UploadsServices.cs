using CloudinaryDotNet;
using Trazent.Api.Core.Implementations.Repositories;
using Microsoft.Extensions.Options;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Implementations.Services;

/// <summary>
/// Signs direct uploads to Cloudinary (the photo never goes through the API).
/// The API decides folder and public_id; the client cannot choose them:
/// <list type="bullet">
/// <item><c>folder</c> = <c>trazent/&lt;company code&gt;/attendances|evidences</c> (D-26).</item>
/// <item><c>public_id</c> = the capture's clientId, so retrying an upload overwrites the same photo.</item>
/// <item><c>type</c> = <c>authenticated</c>: photos are private and only served through signed URLs.</item>
/// </list>
/// </summary>
public sealed class UploadsServices : IUploadsServices
{
    public const string DeliveryType = "authenticated";

    private readonly CloudinarySettings _settings;
    private readonly ITenantContext _tenant;
    private readonly IAppDbContext _dbContext;
    private readonly ICoreUnitRepositories _repositories;

    public UploadsServices(
        IOptions<CloudinarySettings> settings,
        ITenantContext tenant,
        IAppDbContext dbContext,
        ICoreUnitRepositories repositories)
    {
        _settings = settings.Value;
        _tenant = tenant;
        _dbContext = dbContext;
        _repositories = repositories;
    }

    public async Task<IResult<UploadSignature>> CreateSignatureAsync(UploadKind kind, Guid clientId)
    {
        if (!Enum.IsDefined(kind))
            return Failure(ErrorCodes.BadUserInput, "Invalid upload kind.");

        if (clientId == Guid.Empty)
            return Failure(ErrorCodes.BadUserInput, "clientId is required.");

        if (!_settings.IsConfigured)
            return Failure(ErrorCodes.InternalServerError, "Cloudinary is not configured.");

        var companyCode = _tenant.CompanyCode;
        if (string.IsNullOrEmpty(companyCode))
            return Failure(ErrorCodes.Unauthenticated, "Unauthenticated.");

        // A registered capture's photo is final: signing again would let it be overwritten in
        // Cloudinary after review. Retries before registering (same clientId) are still allowed.
        await _dbContext.EnsureConnectionAsync();
        _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
        if (await _repositories.AttendancesRepository.ClientIdIsRegisteredAsync(clientId))
            return Failure(ErrorCodes.Conflict, "This capture is already registered; its photo can't be replaced.");

        var folder = $"trazent/{companyCode}/{FolderFor(kind)}";
        var publicId = clientId.ToString("D");
        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        // Exactly the parameters the phone sends besides file, api_key and signature.
        var parameters = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["folder"] = folder,
            ["public_id"] = publicId,
            ["timestamp"] = timestamp,
            ["type"] = DeliveryType
        };

        var cloudinary = new Cloudinary(new Account(_settings.CloudName, _settings.ApiKey, _settings.ApiSecret));

        return Result.Success(new UploadSignature
        {
            CloudName = _settings.CloudName,
            ApiKey = _settings.ApiKey,
            Timestamp = timestamp,
            Signature = cloudinary.Api.SignParameters(parameters),
            Folder = folder,
            PublicId = publicId,
            DeliveryType = DeliveryType
        });
    }

    public static string FolderFor(UploadKind kind) => kind switch
    {
        UploadKind.ATTENDANCE => "attendances",
        UploadKind.EVIDENCE => "evidences",
        _ => throw new ArgumentOutOfRangeException(nameof(kind))
    };

    private static IResult<UploadSignature> Failure(string code, string message) =>
        Result.Failed<UploadSignature>(new Error(code, message));
}
