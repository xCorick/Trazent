using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;

namespace Trazent.Tests.Integration;

/// <summary>
/// Levanta la API completa en memoria (WebApplicationFactory) conectada a un PostgreSQL REAL
/// que ya tiene aplicadas las migraciones y funciones de db/ (en GitHub Actions lo hace el job
/// "api-integration" con scripts/apply-pending.sh).
///
/// Variables que lee (con valores por defecto para el contenedor de CI):
///   TEST_DB_CONNECTION  cadena de conexión a la base de pruebas.
/// La empresa de pruebas se registra con el código "ci".
/// </summary>
public sealed class TrazentApiFactory : WebApplicationFactory<Program>
{
    public const string CompanyCode = "pruebas";
    public const string AdminEmail = "admin.ci@trazent.mx";
    public const string AdminPassword = "Prueba-CI-2026!";
    public const string CompanyName = "Empresa de integración";

    public static readonly string ConnectionString =
        Environment.GetEnvironmentVariable("TEST_DB_CONNECTION")
        ?? "Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=trazent_ci";

    public TrazentApiFactory()
    {

// Igual que Program.cs: debe activarse ANTES de usar Npgsql (lo lee una sola vez).
        AppContext.SetSwitch("Npgsql.EnableStoredProcedureCompatMode", true);

        // Program.cs lee esta configuración antes de Build(); por eso se pasa como variables de entorno.
        Environment.SetEnvironmentVariable("Auth__SigningKey", "clave-de-pruebas-de-integracion-con-mas-de-32-bytes");
        Environment.SetEnvironmentVariable($"Tenants__{CompanyCode}__ConnectionString", ConnectionString);
        SeedAdminUser();
    }

    /// <summary>Crea (una sola vez) la empresa y un administrador con contraseña conocida.</summary>
    private static void SeedAdminUser()
    {
        using var connection = new NpgsqlConnection(ConnectionString);
        connection.Open();

        using (var exists = new NpgsqlCommand("SELECT 1 FROM public.users WHERE email = @e", connection))
        {
            exists.Parameters.AddWithValue("e", AdminEmail);
            if (exists.ExecuteScalar() is not null) return;
        }

        var hash = new PasswordHasher<object>().HashPassword(new object(), AdminPassword);

        using var insert = new NpgsqlCommand(
            """
            WITH c AS (
                INSERT INTO public.companies (name) VALUES (@company) RETURNING id
            )
            INSERT INTO public.users
                (company_id, full_name, role, status, user_name, email,
                 password_hash, security_stamp, concurrency_stamp)
            SELECT c.id, 'Administrador CI', 0, 0, @email, @email,
                   @hash, gen_random_uuid()::text, gen_random_uuid()::text
              FROM c;
            """, connection);
        insert.Parameters.AddWithValue("company", CompanyName);
        insert.Parameters.AddWithValue("email", AdminEmail);
        insert.Parameters.AddWithValue("hash", hash);
        insert.ExecuteNonQuery();
    }
}
