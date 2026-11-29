using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;

namespace Trazent.Api.DataAccess
{
    /// <summary>
    /// Company catalog: maps each company code to its database connection string.
    /// Loaded from the <c>Tenants</c> configuration section:
    /// <c>Tenants:&lt;code&gt;:ConnectionString</c> in appsettings or user-secrets, and
    /// <c>Tenants__&lt;code&gt;__ConnectionString</c> as an environment variable in Render.
    /// Adding a new company requires adding its configuration entry and restarting the API.
    /// </summary>
    public sealed partial class TenantCatalog
    {
        public const string SectionName = "Tenants";

        private readonly IReadOnlyDictionary<string, string> _connectionStrings;

        public TenantCatalog(IConfiguration configuration)
        {
            var connectionStrings = new Dictionary<string, string>(StringComparer.Ordinal);

            foreach (var tenant in configuration.GetSection(SectionName).GetChildren())
            {
                var code = tenant.Key.Trim().ToLowerInvariant();
                if (!IsValidCode(code))
                    throw new InvalidOperationException(
                        $"Company code '{tenant.Key}' is invalid: use lowercase letters, digits, and hyphens, between 3 and 40 characters long.");

                var connectionString = tenant["ConnectionString"];
                if (string.IsNullOrWhiteSpace(connectionString))
                    throw new InvalidOperationException(
                        $"Missing configuration value: {SectionName}:{tenant.Key}:ConnectionString.");

                if (!connectionStrings.TryAdd(code, connectionString))
                    throw new InvalidOperationException(
                        $"Company code '{code}' is duplicated in configuration section '{SectionName}'.");
            }
            _connectionStrings = connectionStrings;
        }

        public int Count => _connectionStrings.Count;

        public IEnumerable<string> Codes => _connectionStrings.Keys;

        public bool Contains(string code) => _connectionStrings.ContainsKey(code);

        public bool TryGetConnectionString(string code, out string connectionString) =>
            _connectionStrings.TryGetValue(code, out connectionString!);

        //// <summary>Company code format with lowercase letters, digits, and hyphens, between 3 and 40 characters long.</summary>
        public static bool IsValidCode(string? code) =>
            !string.IsNullOrEmpty(code) && CompanyCodePattern().IsMatch(code);

        [GeneratedRegex("^[a-z0-9-]{3,40}$")]
        private static partial Regex CompanyCodePattern();
    }
}
