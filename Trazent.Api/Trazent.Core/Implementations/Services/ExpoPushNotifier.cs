using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Trazent.Api.Core.Implementations.Repositories;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;

namespace Trazent.Core.Implementations.Services;

/// <summary>
/// Sends push notifications through the Expo Push Service (D-07). No Firebase SDK: Expo delivers through
/// FCM with the credentials uploaded to the Expo project. Tokens live in each company's database (D-21),
/// so this runs inside the request of that company, with the same <see cref="IAppDbContext"/>.
/// </summary>
public sealed class ExpoPushNotifier : IPushNotifier
{
    public static readonly Uri SendUri = new("https://exp.host/--/api/v2/push/send");

    /// <summary>Expo accepts up to 100 messages per request.</summary>
    private const int MaxMessagesPerRequest = 100;

    private readonly HttpClient _http;
    private readonly IAppDbContext _dbContext;
    private readonly ICoreUnitRepositories _repositories;
    private readonly ExpoSettings _settings;
    private readonly ILogger<ExpoPushNotifier> _logger;

    public ExpoPushNotifier(
        HttpClient http,
        IAppDbContext dbContext,
        ICoreUnitRepositories repositories,
        IOptions<ExpoSettings> settings,
        ILogger<ExpoPushNotifier> logger)
    {
        _http = http;
        _dbContext = dbContext;
        _repositories = repositories;
        _settings = settings.Value;
        _logger = logger;
    }

    #region NotifyUserAsync
    public async Task NotifyUserAsync(Guid userId, PushMessage message, CancellationToken cancellationToken = default)
    {
        try
        {
            await _dbContext.EnsureConnectionAsync();
            _repositories.SetConnection(_dbContext.Connection, _dbContext.Transaction);
            var tokens = await _repositories.DevicesRepository.GetDeviceTokensByUserAsync(userId);

            foreach (var chunk in tokens.Chunk(MaxMessagesPerRequest))
                await SendAsync(chunk, message, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Push notification '{Type}' to user {UserId} failed.",
                message.Data.GetValueOrDefault("type"), userId);
        }
    }

    /// <summary>Sends one request to Expo and removes the tokens that Expo reports as not registered.</summary>
    private async Task SendAsync(string[] tokens, PushMessage message, CancellationToken cancellationToken)
    {
        var payload = tokens.Select(token => new
        {
            to = token,
            title = message.Title,
            body = message.Body,
            data = message.Data,
            sound = "default",
            channelId = "default",
            priority = "high"
        });

        using var request = new HttpRequestMessage(HttpMethod.Post, SendUri) { Content = JsonContent.Create(payload) };
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if (!string.IsNullOrWhiteSpace(_settings.AccessToken))
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _settings.AccessToken);

        using var response = await _http.SendAsync(request, cancellationToken);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("Expo push request failed with {Status}: {Body}", (int)response.StatusCode, body);
            return;
        }

        // One ticket per message, in the same order as the request.
        using var json = JsonDocument.Parse(body);
        if (!json.RootElement.TryGetProperty("data", out var tickets) || tickets.ValueKind != JsonValueKind.Array)
            return;

        var index = 0;
        foreach (var ticket in tickets.EnumerateArray())
        {
            var token = index < tokens.Length ? tokens[index] : null;
            index++;
            if (ticket.GetProperty("status").GetString() == "ok" || token is null)
                continue;

            var error = ticket.TryGetProperty("details", out var details) && details.TryGetProperty("error", out var code)
                ? code.GetString()
                : null;

            if (error == "DeviceNotRegistered")
            {
                // The app was uninstalled or the token expired: stop sending to it.
                await _repositories.DevicesRepository.DeleteDeviceTokenAsync(token);
                _logger.LogInformation("Removed push token that Expo reports as not registered.");
            }
            else
            {
                _logger.LogWarning("Expo rejected a push message: {Error} {Message}", error,
                    ticket.TryGetProperty("message", out var text) ? text.GetString() : null);
            }
        }
    }
    #endregion
}
