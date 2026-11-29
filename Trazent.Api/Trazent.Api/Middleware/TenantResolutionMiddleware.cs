using Trazent.Api.DataAccess;
using Trazent.Infraestructure.Common.Constants;

namespace Trazent.Api.Middleware;

/// <summary>
/// Resolves the company for each <c>/graphql</c> request 
/// <list type="number">
/// <item>Reads the <c>X-Company-Code</c> header and validates its format (S-02).</item>
/// <item>Checks whether the code exists in the company catalog (P-10: configuration).</item>
/// <item>If the request includes a token, requires its <c>company_code</c> claim to match.</item>
/// </list>
/// If any validation fails, returns an error in GraphQL format (<c>errors[].extensions.code</c>),
/// which is what clients consume. Must be registered after <c>UseAuthentication</c>.
/// </summary>
public sealed class TenantResolutionMiddleware
{
    public const string HeaderName = "X-Company-Code";

    private readonly RequestDelegate _next;

    public TenantResolutionMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context, TenantCatalog catalog, ITenantContext tenant)
    {
        if (!context.Request.Path.StartsWithSegments("/graphql")
            || HttpMethods.IsOptions(context.Request.Method))
        {
            await _next(context);
            return;
        }

        var companyCode = context.Request.Headers[HeaderName].ToString().Trim();

        if (companyCode.Length == 0)
        {
            await WriteErrorAsync(context, StatusCodes.Status400BadRequest, ErrorCodes.BadUserInput,
                $"Falta el encabezado {HeaderName}.");
            return;
        }

        // Contract: Invalid formats and codes not found in the catalog return the same response.
        if (!TenantCatalog.IsValidCode(companyCode) || !catalog.Contains(companyCode))
        {
            await WriteErrorAsync(context, StatusCodes.Status404NotFound, ErrorCodes.NotFound,
                "Empresa no encontrada.");
            return;
        }

        if (context.User.Identity?.IsAuthenticated == true
            && context.User.FindFirst(TenantClaimTypes.CompanyCode)?.Value != companyCode)
        {
            await WriteErrorAsync(context, StatusCodes.Status403Forbidden, ErrorCodes.Forbidden,
                "La sesión no pertenece a esta empresa.");
            return;
        }

        tenant.SetCompanyCode(companyCode);
        await _next(context);
    }

    private static Task WriteErrorAsync(HttpContext context, int statusCode, string code, string message)
    {
        context.Response.StatusCode = statusCode;
        return context.Response.WriteAsJsonAsync(new
        {
            errors = new[] { new { message, extensions = new { code } } }
        });
    }
}
