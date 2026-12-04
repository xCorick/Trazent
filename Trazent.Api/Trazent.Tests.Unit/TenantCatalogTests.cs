using Microsoft.Extensions.Configuration;
using Trazent.Api.DataAccess;

namespace Trazent.Tests.Unit;

/// <summary>
/// Pruebas unitarias del catálogo de empresas (D-28, S-02).
/// No usan base de datos ni red: solo la clase TenantCatalog con una configuración en memoria.
/// Plantilla para el equipo: cada integrante agrega su archivo &lt;Clase&gt;Tests.cs en esta carpeta.
/// </summary>
public class TenantCatalogTests
{
    private static IConfiguration Config(params (string Key, string? Value)[] values) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values.Select(v => new KeyValuePair<string, string?>(v.Key, v.Value)))
            .Build();

    [Theory]
    [InlineData("demo")]
    [InlineData("acme-2026")]
    [InlineData("abc")]
    public void IsValidCode_AceptaCodigosConFormatoCorrecto(string code) =>
        Assert.True(TenantCatalog.IsValidCode(code));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("ab")]                 // menos de 3 caracteres
    [InlineData("Demo")]               // mayúsculas
    [InlineData("demo empresa")]       // espacios
    [InlineData("demo_1")]             // guion bajo
    public void IsValidCode_RechazaCodigosConFormatoIncorrecto(string? code) =>
        Assert.False(TenantCatalog.IsValidCode(code));

    [Fact]
    public void Constructor_CargaEmpresasYNormalizaElCodigo()
    {
        var catalog = new TenantCatalog(Config(
            ("Tenants:DEMO:ConnectionString", "Host=a;Database=demo"),
            ("Tenants:acme:ConnectionString", "Host=b;Database=acme")));

        Assert.Equal(2, catalog.Count);
        Assert.True(catalog.Contains("demo"));
        Assert.True(catalog.TryGetConnectionString("acme", out var cs));
        Assert.Equal("Host=b;Database=acme", cs);
    }

    [Fact]
    public void Constructor_FallaSiFaltaLaCadenaDeConexion()
    {
        var ex = Assert.Throws<InvalidOperationException>(() =>
            new TenantCatalog(Config(("Tenants:demo:ConnectionString", ""))));

        Assert.Contains("ConnectionString", ex.Message);
    }

    [Fact]
    public void Constructor_FallaSiElCodigoEsInvalido()
    {
        Assert.Throws<InvalidOperationException>(() =>
            new TenantCatalog(Config(("Tenants:x:ConnectionString", "Host=a"))));
    }

    [Fact]
    public void TryGetConnectionString_DevuelveFalseParaEmpresaDesconocida()
    {
        var catalog = new TenantCatalog(Config(("Tenants:demo:ConnectionString", "Host=a")));

        Assert.False(catalog.TryGetConnectionString("otra", out _));
    }
}
