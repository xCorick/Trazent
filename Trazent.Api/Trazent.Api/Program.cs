using System.Security.Claims;
using System.Text;
using GraphQL.AspNet.Configuration;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.IdentityModel.Tokens;
using Trazent.Api.DataAccess;
using Trazent.Api.GraphQL;
using Trazent.Api.GraphQL.Mapping;
using Trazent.Api.Middleware;
using Trazent.Api.Observability;
using Trazent.Api.Realtime;
using Trazent.Core.Implementations.Services;
using Trazent.Core.Infraestructure.Services;
using Trazent.Core;
using AutoMapper;

System.AppContext.SetSwitch(
    "Npgsql.EnableStoredProcedureCompatMode",
    true);

var builder = WebApplication.CreateBuilder(args);

// Monitoreo: métricas, registros y trazas con OpenTelemetry + health checks (ver Observability/).
builder.AddTrazentObservability();

var authSettings = builder.Configuration.GetSection("Auth").Get<AuthSettings>()
    ?? new AuthSettings();
var signingKeyBytes = Encoding.UTF8.GetBytes(authSettings.SigningKey);

if (signingKeyBytes.Length < 32)
    throw new InvalidOperationException(
        "Configure Auth:SigningKey with at least 32 bytes using a secret store or environment variable.");

if (authSettings.AccessTokenMinutes <= 0
    || authSettings.RefreshTokenDays <= 0
    || authSettings.MaxFailedAttempts <= 0
    || authSettings.LockoutMinutes <= 0)
    throw new InvalidOperationException("Auth token and lockout durations must be greater than zero.");

// Company catalog (P-10: configuration). Each company has its own database
var tenantCatalog = new TenantCatalog(builder.Configuration);
if (tenantCatalog.Count == 0)
    throw new InvalidOperationException(
        "Configure at least one company in Tenants:<code>:ConnectionString "
        + "(user-secrets locally, Tenants__<code>__ConnectionString on Render).");

builder.Services.AddSingleton(tenantCatalog);
builder.Services.AddScoped<ITenantContext, TenantContext>();
builder.Services.AddScoped<IDatabaseConnection, DatabaseConnection>();
builder.Services.RegisterCoreServices();
builder.Services.Configure<AuthSettings>(builder.Configuration.GetSection("Auth"));
builder.Services.Configure<CloudinarySettings>(builder.Configuration.GetSection(CloudinarySettings.SectionName));
builder.Services.Configure<AttendanceSettings>(builder.Configuration.GetSection(AttendanceSettings.SectionName));
builder.Services.Configure<ExpoSettings>(builder.Configuration.GetSection(ExpoSettings.SectionName));
builder.Services.AddHttpClient<IPushNotifier, ExpoPushNotifier>(client => client.Timeout = TimeSpan.FromSeconds(5));
builder.Services.AddSignalR();
// Render terminates HTTPS in its proxy and calls the API over HTTP with X-Forwarded-For/Proto.
// The proxy's address isn't fixed, so every proxy is trusted; the API is only reachable through Render.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});
builder.Services.AddScoped<IRealtimeNotifier, SignalRRealtimeNotifier>();
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = authSettings.Issuer,
            ValidateAudience = true,
            ValidAudience = authSettings.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(signingKeyBytes),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = ClaimTypes.Name,
            RoleClaimType = ClaimTypes.Role
        };
        // Browsers can't send the Authorization header on a WebSocket, so SignalR sends the token as
        // ?access_token=...; it's accepted only on the hubs.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var token = context.Request.Query["access_token"].ToString();
                if (token.Length > 0 && context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                    context.Token = token;
                return Task.CompletedTask;
            }
        };
    });
builder.Services.AddAuthorization();
builder.Services.AddAutoMapper(configuration =>
    configuration.AddMaps(typeof(CompaniesMappingProfile).Assembly));
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy =>
        policy
            .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [])
            .AllowAnyHeader()
            .AllowAnyMethod()));

// Add services to the container.

builder.Services.AddControllers();

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();


// Add GraphQL
SchemaOptions? graphQLOptions = null;
builder.Services
    .AddGraphQL(option =>
    {
        option.AddAssembly(typeof(Program).Assembly);
        graphQLOptions = option;
    })
    .UseContractInputErrors(graphQLOptions
        ?? throw new InvalidOperationException("GraphQL options were not configured."));

var app = builder.Build();

// First, so the rest of the pipeline sees the client's real IP and scheme. No UseHttpsRedirection:
// behind Render the API only receives HTTP, and Render already redirects to HTTPS.
app.UseForwardedHeaders();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors();

app.UseAuthentication();
app.UseMiddleware<TenantResolutionMiddleware>();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
    // X-Company-Code would be rejected by the company middleware. Starts with the first company in the catalog.
    app.UseGraphQLGraphiQL("/ui/playground", new GraphQL.Server.Ui.GraphiQL.GraphiQLOptions
    {
        GraphQLEndPoint = "/graphql",
        Headers = new Dictionary<string, string>
        {
            [TenantResolutionMiddleware.HeaderName] = tenantCatalog.Codes.Order(StringComparer.Ordinal).First()
        }
    });
app.UseGraphQL();

app.MapControllers();
app.MapHub<EventsHub>(EventsHub.Route);

app.MapTrazentHealthChecks();

app.Run();

// Permite que el proyecto Trazent.Tests.Integration use WebApplicationFactory<Program>.
public partial class Program;