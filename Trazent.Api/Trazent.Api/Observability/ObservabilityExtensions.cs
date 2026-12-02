using Microsoft.Extensions.Diagnostics.HealthChecks;
using Npgsql;
using OpenTelemetry;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Trazent.Api.DataAccess;

namespace Trazent.Api.Observability;

/// <summary>
/// Monitoreo de la API con OpenTelemetry (los tres pilares):
///   • Métricas: peticiones HTTP (duración, códigos), Kestrel, runtime de .NET (GC, hilos) y Npgsql.
///   • Registros: los ILogger existentes salen como logs estructurados ligados a la traza.
///   • Trazas: cada petición a /graphql con sus llamadas a PostgreSQL (Npgsql) y HTTP salientes (Cloudinary, Expo).
/// Solo exporta si existe OTEL_EXPORTER_OTLP_ENDPOINT (Grafana Cloud en Render); en local, CI y pruebas no envía nada.
/// </summary>
public static class ObservabilityExtensions
{
    public const string ServiceName = "trazent-api";

    public static WebApplicationBuilder AddTrazentObservability(this WebApplicationBuilder builder)
    {
        var exportEnabled = !string.IsNullOrWhiteSpace(builder.Configuration["OTEL_EXPORTER_OTLP_ENDPOINT"]);

        builder.Logging.AddOpenTelemetry(logging =>
        {
            logging.IncludeFormattedMessage = true;
            logging.IncludeScopes = true;
        });

        var otel = builder.Services.AddOpenTelemetry()
            .ConfigureResource(resource => resource
                .AddService(
                    serviceName: ServiceName,
                    serviceVersion: Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT") ?? "local")
                .AddAttributes(new Dictionary<string, object>
                {
                    ["deployment.environment"] = builder.Environment.EnvironmentName
                }))
            .WithMetrics(metrics => metrics
                .AddAspNetCoreInstrumentation()
                .AddHttpClientInstrumentation()
                .AddRuntimeInstrumentation()
                .AddMeter("Microsoft.AspNetCore.Hosting")
                .AddMeter("Microsoft.AspNetCore.Server.Kestrel")
                .AddMeter("Npgsql"))
            .WithTracing(tracing => tracing
                .AddAspNetCoreInstrumentation(options =>
                {
                    // No trazar los chequeos de salud (los llama el monitor cada pocos minutos).
                    options.Filter = context => !context.Request.Path.StartsWithSegments("/health");
                })
                .AddHttpClientInstrumentation()
                .AddSource("Npgsql"));

        if (exportEnabled)
            otel.UseOtlpExporter(); // Usa OTEL_EXPORTER_OTLP_ENDPOINT / _PROTOCOL / _HEADERS

        builder.Services.AddHealthChecks()
            .AddCheck<TenantDatabasesHealthCheck>("databases", tags: ["ready"]);

        return builder;
    }

    /// <summary>
    /// /health        → la API está viva (no toca la base; lo usa Render como health check).
    /// /health/ready  → además abre conexión a la base de cada empresa (lo usa el monitor programado).
    /// </summary>
    public static WebApplication MapTrazentHealthChecks(this WebApplication app)
    {
        app.MapHealthChecks("/health", new() { Predicate = _ => false });
        app.MapHealthChecks("/health/ready", new() { Predicate = check => check.Tags.Contains("ready") });

        // Commit desplegado (Render define RENDER_GIT_COMMIT). El pipeline de CD lo consulta para saber
        // cuándo terminó de publicarse la versión nueva antes de correr las pruebas de sistema.
        app.MapGet("/version", () => Results.Ok(new
        {
            commit = Environment.GetEnvironmentVariable("RENDER_GIT_COMMIT") ?? "local",
            environment = app.Environment.EnvironmentName
        }));
        return app;
    }
}

/// <summary>Ejecuta SELECT 1 en la base de cada empresa del catálogo.</summary>
public sealed class TenantDatabasesHealthCheck(TenantCatalog catalog) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        var failed = new List<string>();

        foreach (var code in catalog.Codes)
        {
            if (!catalog.TryGetConnectionString(code, out var connectionString)) continue;
            try
            {
                await using var connection = new NpgsqlConnection(connectionString);
                await connection.OpenAsync(cancellationToken);
                await using var command = new NpgsqlCommand("SELECT 1", connection);
                await command.ExecuteScalarAsync(cancellationToken);
            }
            catch (Exception)
            {
                failed.Add(code);
            }
        }

        return failed.Count == 0
            ? HealthCheckResult.Healthy($"{catalog.Count} base(s) disponibles.")
            : HealthCheckResult.Unhealthy($"Sin conexión: {string.Join(", ", failed)}");
    }
}
