using System.Globalization;
using System.Security.Claims;
using AutoMapper;
using GraphQL.AspNet;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.EvidencesType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Common.Extensions;
using TaskEntity = Trazent.Infraestructure.Common.Entities.Tasks;

namespace Trazent.Api.Controllers;

[GraphRoute("evidences")]
public sealed class EvidencesController : AppControllerBase
{
    private const string AdminOrSupervisor = "0,1";
    private const string Contractor = "2";

    private readonly IEvidencesServices _services;

    public EvidencesController(IEvidencesServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    /// <summary>The company's evidences, optionally filtered by review status or task (web panel).</summary>
    [Authorize(Roles = AdminOrSupervisor)]
    [Query("list", typeof(List<EvidenceType>))]
    public Task<IGraphActionResult> List(EvidenceFilterInput? filter = null)
    {
        if (!TryGetCompanyId(out var companyId))
            return Unauthenticated();

        ReviewStatusTypeEnum? status = null;
        if (filter?.Status is int value)
        {
            if (!Enum.IsDefined(typeof(ReviewStatusTypeEnum), value))
                return BadInput("Invalid review status.");
            status = (ReviewStatusTypeEnum)value;
        }

        return ValidateInputModel(() => _services
            .GetEvidencesByCompanyAsync(companyId, status, filter?.TaskId)
            .MapAsync(Resolve));
    }

    /// <summary>A task's evidences. Contractors only see evidences of tasks assigned to them.</summary>
    [Authorize]
    [Query("byTask", typeof(List<EvidenceType>))]
    public Task<IGraphActionResult> ByTask(GraphId taskId)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        // GraphId = the contract's ID scalar; clients declare $taskId: ID!.
        if (!Guid.TryParse(taskId.Value, out var id))
            return BadInput("Invalid task identifier.");

        Guid? assignedToId = User.IsInRole(Contractor) ? userId : null;
        return ValidateInputModel(() => _services.GetEvidencesByTaskAsync(id, companyId, assignedToId).MapAsync(Resolve));
    }

    /// <summary>Registers a photo that backs a task (mobile app, online or from the offline outbox).</summary>
    [Authorize(Roles = Contractor)]
    [Mutation("register", typeof(EvidenceType))]
    public Task<IGraphActionResult> Register(RegisterEvidenceInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        if (!DateTimeOffset.TryParse(input.CapturedAtDevice, CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal, out var capturedAt))
            return BadInput("Invalid capturedAtDevice; use ISO 8601.");

        var evidence = new Evidence
        {
            ClientId = input.ClientId,
            Company = new Companies { Id = companyId },
            Task = new TaskEntity { Id = input.TaskId },
            User = new Users { Id = userId },
            FileKey = input.FileKey.Trim(),
            Comment = string.IsNullOrWhiteSpace(input.Comment) ? null : input.Comment.Trim(),
            CapturedAtDevice = capturedAt.UtcDateTime
        };

        return ValidateInputModel(() => _services.RegisterEvidenceAsync(evidence, companyId).MapAsync(Resolve));
    }

    /// <summary>Approves or rejects an evidence (web panel). Rejecting requires a comment.</summary>
    [Authorize(Roles = AdminOrSupervisor)]
    [Mutation("review", typeof(EvidenceType))]
    public Task<IGraphActionResult> Review(ReviewEvidenceInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        return ValidateInputModel(() => _services
            .ReviewEvidenceAsync(input.EvidenceId, companyId, userId, input.Approve, input.Comment)
            .MapAsync(Resolve));
    }

    private Task<IGraphActionResult> Unauthenticated() =>
        Task.FromResult(Error("Unauthenticated.", ErrorCodes.Unauthenticated));

    private Task<IGraphActionResult> BadInput(string message) =>
        Task.FromResult(Error(message, ErrorCodes.BadUserInput));

    private bool TryGetCompanyId(out Guid companyId) =>
        Guid.TryParse(HttpContext?.User?.FindFirst("company_id")?.Value, out companyId);

    private bool TryGetUserId(out Guid userId)
    {
        var claim = HttpContext?.User?.FindFirst("user_id")
            ?? HttpContext?.User?.FindFirst(ClaimTypes.NameIdentifier)
            ?? HttpContext?.User?.FindFirst("sub");
        return Guid.TryParse(claim?.Value, out userId);
    }
}
