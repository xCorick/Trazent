namespace Trazent.Core.Infraestructure.Services;

/// <summary>Sends push notifications to a user's phones (D-07: Expo Push Service, delivered by FCM).</summary>
public interface IPushNotifier
{
    /// <summary>
    /// Sends to every phone of the user. Never throws: a push failure must not break the operation
    /// that triggered it. Call it only after the transaction is committed.
    /// </summary>
    Task NotifyUserAsync(Guid userId, PushMessage message, CancellationToken cancellationToken = default);
}

/// <param name="Data">Read by the app to open the right screen; always includes a "type".</param>
public sealed record PushMessage(string Title, string Body, IReadOnlyDictionary<string, string> Data);

public sealed class ExpoSettings
{
    public const string SectionName = "Expo";

    /// <summary>
    /// Only needed if "Enhanced push security" is enabled in the Expo project (Expo__AccessToken on Render).
    /// Without it, notifications are sent without the Authorization header.
    /// </summary>
    public string? AccessToken { get; set; }
}
