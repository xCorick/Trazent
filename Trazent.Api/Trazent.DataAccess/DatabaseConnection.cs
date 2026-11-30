using Microsoft.Extensions.Logging;
using Npgsql;
using Trazent.DataAccess;


namespace Trazent.Api.DataAccess
{
    /// <summary>
    /// Opens the connection to the database associated with the request's company.
    /// It is scoped: each request resolves its connection string from the catalog using the
    /// company code set in <see cref="ITenantContext"/>.
    /// </summary>
    public class DatabaseConnection : IDatabaseConnection
    {
        private readonly TenantCatalog _catalog;
        private readonly ITenantContext _tenant;
        private readonly ILogger<DatabaseConnection> _logger;

        public DatabaseConnection(TenantCatalog catalog, ITenantContext tenant, ILogger<DatabaseConnection> logger)
        {
            _catalog = catalog;
            _tenant = tenant;
            _logger = logger;
        }

        public async Task<NpgsqlConnection> CreateConnectionAsync(CancellationToken cancellationToken)
        {
            var companyCode = _tenant.CompanyCode;
            if (companyCode is null || !_catalog.TryGetConnectionString(companyCode, out var connectionString))
                throw new InvalidOperationException(
                    "Unable to resolve the company for this request. Ensure the company middleware has been executed before accessing the tenant context.");

            NpgsqlConnection? connection = null;
            try
            {
                connection = new NpgsqlConnection(connectionString);
                await connection.OpenAsync(cancellationToken);

                _logger.LogInformation("Database connection established successfully.");
                return connection;
            }
            catch (Exception ex)
            {
                if (connection is not null)
                {
                    await connection.DisposeAsync();
                }

                if (ex is NpgsqlException)
                {
                    _logger.LogError(ex, "Database connection failed. NpgsqlException: {Message}", ex.Message);
                    throw new DatabaseConnectionException("Failed to connect to the database.", ex);
                }

                if (ex is TimeoutException)
                {
                    _logger.LogError(ex, "Database connection timed out.");
                    throw new DatabaseConnectionException("Database connection timed out.", ex);
                }

                _logger.LogError(ex, "Unexpected error when connecting to the database.");
                throw new DatabaseConnectionException("Unexpected database connection error.", ex);
            }
        }
    }
}
