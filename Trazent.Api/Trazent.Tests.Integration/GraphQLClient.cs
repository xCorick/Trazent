using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Trazent.Tests.Integration;

/// <summary>Ayudante para enviar operaciones a POST /graphql como lo hacen la web y la app móvil.</summary>
internal static class GraphQLClient
{
    public static async Task<(HttpResponseMessage Response, JsonElement Body)> PostAsync(
        HttpClient client,
        string query,
        object? variables = null,
        string? companyCode = TrazentApiFactory.CompanyCode,
        string? accessToken = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/graphql")
        {
            Content = JsonContent.Create(new { query, variables })
        };

        if (companyCode is not null)
            request.Headers.Add("X-Company-Code", companyCode);
        if (accessToken is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);

        var response = await client.SendAsync(request);
        var text = await response.Content.ReadAsStringAsync();
        var body = string.IsNullOrWhiteSpace(text)
            ? default
            : JsonDocument.Parse(text).RootElement.Clone();
        return (response, body);
    }

    /// <summary>Devuelve errors[0].extensions.code, o null si no hay errores.</summary>
    public static string? FirstErrorCode(JsonElement body) =>
        body.ValueKind == JsonValueKind.Object
        && body.TryGetProperty("errors", out var errors)
        && errors.GetArrayLength() > 0
        && errors[0].TryGetProperty("extensions", out var ext)
        && ext.TryGetProperty("code", out var code)
            ? code.GetString()
            : null;

    public const string LoginMutation =
        """
        mutation Login($input: LoginInput!) {
          auth { login(input: $input) { accessToken refreshToken mustChangePassword } }
        }
        """;
}
