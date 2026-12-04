using Microsoft.AspNetCore.SignalR;
using Trazent.Api.DataAccess;
using Trazent.Core.Infraestructure.Services;

namespace Trazent.Api.Realtime;

/// <summary>Sends <see cref="RealtimeEvent"/>s to the groups of the request's company. Never throws.</summary>
public sealed class SignalRRealtimeNotifier : IRealtimeNotifier
{
    private readonly IHubContext<EventsHub> _hub;
    private readonly ITenantContext _tenant;
    private readonly ILogger<SignalRRealtimeNotifier> _logger;

    public SignalRRealtimeNotifier(
        IHubContext<EventsHub> hub, ITenantContext tenant, ILogger<SignalRRealtimeNotifier> logger)
    {
        _hub = hub;
        _tenant = tenant;
        _logger = logger;
    }

    #region ToCompanyAsync
    public Task ToCompanyAsync(RealtimeEvent realtimeEvent) =>
        SendAsync(code => [RealtimeGroups.Company(code)], realtimeEvent);
    #endregion

    #region ToStaffAsync
    public Task ToStaffAsync(RealtimeEvent realtimeEvent) =>
        SendAsync(code => [RealtimeGroups.Staff(code)], realtimeEvent);
    #endregion

    #region ToUserAndStaffAsync
    public Task ToUserAndStaffAsync(Guid userId, RealtimeEvent realtimeEvent) =>
        SendAsync(code => [RealtimeGroups.User(code, userId.ToString()), RealtimeGroups.Staff(code)], realtimeEvent);
    #endregion

    /// <summary>A connection in both groups (a supervisor who is also the affected user) gets the event once.</summary>
    private async Task SendAsync(Func<string, IReadOnlyList<string>> groups, RealtimeEvent e)
    {
        try
        {
            var companyCode = _tenant.CompanyCode
                ?? throw new InvalidOperationException("No company resolved for this request.");

            await _hub.Clients.Groups(groups(companyCode)).SendAsync(EventsHub.ChangedMethod, new
            {
                entity = e.Entity,
                action = e.Action,
                id = e.Id,
                siteId = e.SiteId,
                taskId = e.TaskId,
                userId = e.UserId,
                at = DateTime.UtcNow
            });
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Real-time event {Entity}/{Action} {Id} could not be sent.", e.Entity, e.Action, e.Id);
        }
    }
}
