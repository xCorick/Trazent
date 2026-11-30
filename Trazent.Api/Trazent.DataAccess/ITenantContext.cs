namespace Trazent.Api.DataAccess
{
    /// <summary>
    /// Company associated with the current request. Set by the company middleware using the
    /// <c>X-Company-Code</c> header, after verifying that the company exists in the catalog.
    /// </summary>
    public interface ITenantContext
    {
        string? CompanyCode { get; }

        void SetCompanyCode(string companyCode);
    }

    public static class TenantClaimTypes
    {
        /// <summary>Token claim containing the company code associated with the current session (D-24).</summary>
        public const string CompanyCode = "company_code";
    }

    public sealed class TenantContext : ITenantContext
    {
        public string? CompanyCode { get; private set; }

        public void SetCompanyCode(string companyCode) => CompanyCode = companyCode;
    }
}
