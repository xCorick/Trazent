using System.Net;

namespace Trazent.Tests.Integration;

/// <summary>
/// Pruebas de integración: recorren middleware de empresa → autenticación JWT → controlador
/// GraphQL → servicio → repositorio → funciones de PostgreSQL, sin simular ninguna capa.
/// </summary>
public class AuthAndTenantIntegrationTests : IClassFixture<TrazentApiFactory>
{
    private readonly HttpClient _client;

    public AuthAndTenantIntegrationTests(TrazentApiFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task SinEncabezadoDeEmpresa_Responde400BadUserInput()
    {
        var (response, body) = await GraphQLClient.PostAsync(_client, "{ __typename }", companyCode: null);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("BAD_USER_INPUT", GraphQLClient.FirstErrorCode(body));
    }

    [Fact]
    public async Task EmpresaInexistente_Responde404NotFound()
    {
        var (response, body) = await GraphQLClient.PostAsync(_client, "{ __typename }", companyCode: "no-existe");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("NOT_FOUND", GraphQLClient.FirstErrorCode(body));
    }

    [Fact]
    public async Task Login_ConCredencialesIncorrectas_RespondeUnauthenticated()
    {
        var (_, body) = await GraphQLClient.PostAsync(_client, GraphQLClient.LoginMutation, new
        {
            input = new
            {
                email = TrazentApiFactory.AdminEmail,
                password = "contraseña-equivocada",
                companyCode = TrazentApiFactory.CompanyCode
            }
        });

        Assert.True(GraphQLClient.FirstErrorCode(body) == "UNAUTHENTICATED", body.GetRawText());
    }

    [Fact]
    public async Task Login_Correcto_EmiteTokenYPermiteConsultarLaEmpresa()
    {
        // 1) Inicio de sesión contra la base real
        var (_, loginBody) = await GraphQLClient.PostAsync(_client, GraphQLClient.LoginMutation, new
        {
            input = new
            {
                email = TrazentApiFactory.AdminEmail,
                password = TrazentApiFactory.AdminPassword,
                companyCode = TrazentApiFactory.CompanyCode
            }
        });

        Assert.True(GraphQLClient.FirstErrorCode(loginBody) is null, loginBody.GetRawText());
        var session = loginBody.GetProperty("data").GetProperty("auth").GetProperty("login");
        var accessToken = session.GetProperty("accessToken").GetString();
        Assert.False(string.IsNullOrWhiteSpace(accessToken));
        Assert.False(session.GetProperty("mustChangePassword").GetBoolean());

        // 2) Con el token, una operación protegida lee de la base de la empresa
        var (_, mineBody) = await GraphQLClient.PostAsync(_client,
            "{ companies { mine { name isActive } } }", accessToken: accessToken);

        Assert.Null(GraphQLClient.FirstErrorCode(mineBody));
        var company = mineBody.GetProperty("data").GetProperty("companies").GetProperty("mine");
        Assert.Equal(TrazentApiFactory.CompanyName, company.GetProperty("name").GetString());
        Assert.True(company.GetProperty("isActive").GetBoolean());
    }

    [Fact]
    public async Task OperacionProtegida_SinToken_NoDevuelveDatos()
    {
        var (_, body) = await GraphQLClient.PostAsync(_client, "{ companies { mine { name } } }");

        Assert.True(body.TryGetProperty("errors", out _), "Se esperaba un error de autorización.");
    }

    [Fact]
    public async Task Health_Responde200()
    {
        var response = await _client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task HealthReady_VerificaLaConexionALaBase()
    {
        var response = await _client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
