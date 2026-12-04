using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Trazent.Api.DataAccess;

namespace Trazent.Api.Realtime;

/// <summary>
/// Real-time "something changed" events (/hubs/events). Clients only listen to "changed"; they don't call
/// any hub method. The company comes from the token's company_code claim: this route is outside /graphql,
/// so TenantResolutionMiddleware (and the X-Company-Code header) doesn't apply.
/// </summary>
[Authorize]
public sealed class EventsHub : Hub
{
    public const string Route = "/hubs/events";
    public const string ChangedMethod = "changed";

    public override async Task OnConnectedAsync()
    {
        var user = Context.User;
        var company = user?.FindFirst(TenantClaimTypes.CompanyCode)?.Value;
        var userId = user?.FindFirst("user_id")?.Value;
        var mustChangePassword = bool.TryParse(user?.FindFirst("must_change_password")?.Value, out var required)
            && required;

        // With a temporary password the user can't use the system yet (D-25), so it gets no events.
        if (string.IsNullOrEmpty(company) || string.IsNullOrEmpty(userId) || mustChangePassword)
        {
            Context.Abort();
            return;
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, RealtimeGroups.Company(company));
        await Groups.AddToGroupAsync(Context.ConnectionId, RealtimeGroups.User(company, userId));
        if (user!.IsInRole("0") || user.IsInRole("1"))
            await Groups.AddToGroupAsync(Context.ConnectionId, RealtimeGroups.Staff(company));

        await base.OnConnectedAsync();
    }
}

public static class RealtimeGroups
{
    public static string Company(string companyCode) => $"company:{companyCode}";
    public static string Staff(string companyCode) => $"staff:{companyCode}";
    public static string User(string companyCode, string userId) => $"user:{companyCode}:{userId}";
}
