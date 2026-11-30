using System.Globalization;
using System.Security.Claims;
using AutoMapper;
using GraphQL.AspNet;
using GraphQL.AspNet.Attributes;
using GraphQL.AspNet.Interfaces.Controllers;
using Microsoft.AspNetCore.Authorization;
using Trazent.Api.GraphQL.Types.TasksType;
using Trazent.Core.Infraestructure.Services;
using Trazent.Infraestructure.Common.Constants;
using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Common.Extensions;

namespace Trazent.Api.Controllers;

[GraphRoute("tasks")]
public sealed class TasksController : AppControllerBase
{
    private const string AdminOrSupervisor = "0,1";

    private readonly ITasksServices _services;

    public TasksController(ITasksServices services, IMapper mapper) : base(mapper)
    {
        _services = services;
    }

    [Authorize(Roles = AdminOrSupervisor)]
    [Query("list", typeof(List<TaskType>))]
    public Task<IGraphActionResult> List(TaskFilterInput? filter = null)
    {
        if (!TryGetCompanyId(out var companyId))
            return Unauthenticated();

        TaskStatusTypeEnum? status = null;
        if (filter?.Status is int value)
        {
            if (!Enum.IsDefined(typeof(TaskStatusTypeEnum), value))
                return BadInput("Invalid task status.");
            status = (TaskStatusTypeEnum)value;
        }

        return ValidateInputModel(() => _services
            .GetTasksByCompanyAsync(companyId, status, filter?.AssignedToId)
            .MapAsync(Resolve));
    }

    [Authorize]
    [Query("mine", typeof(List<TaskType>))]
    public Task<IGraphActionResult> Mine() =>
        !TryGetUserId(out var userId)
            ? Unauthenticated()
            : ValidateInputModel(() => _services.GetMyTasksAsync(userId).MapAsync(Resolve));

    [Authorize]
    [Query("byId", typeof(TaskType))]
    public Task<IGraphActionResult> ById(GraphId id)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        // GraphId = the contract's ID scalar; clients declare $id: ID!.
        if (!Guid.TryParse(id.Value, out var taskId))
            return BadInput("Invalid task identifier.");

        // Contractors can only see the tasks assigned to them.
        Guid? assignedToId = User.IsInRole("2") ? userId : null;
        return ValidateInputModel(() => _services.GetTaskByIdAsync(taskId, companyId, assignedToId).MapAsync(Resolve));
    }

    [Authorize(Roles = AdminOrSupervisor)]
    [Mutation("create", typeof(TaskType))]
    public Task<IGraphActionResult> Create(CreateTaskInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        DateTime? dueAt = null;
        if (!string.IsNullOrWhiteSpace(input.DueAt))
        {
            if (!DateTimeOffset.TryParse(input.DueAt, CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal, out var parsed))
                return BadInput("Invalid due date; use ISO 8601.");
            dueAt = parsed.UtcDateTime;
        }

        var task = new Tasks
        {
            Company = new Companies { Id = companyId },
            Site = new Sites { Id = input.SiteId },
            AssignedToId = input.AssignedToId,
            CreatedById = userId,
            Title = input.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(input.Description) ? null : input.Description.Trim(),
            DueAt = dueAt
        };

        return ValidateInputModel(() => _services.CreateTaskAsync(task).MapAsync(Resolve));
    }

    [Authorize(Roles = AdminOrSupervisor)]
    [Mutation("changeStatus", typeof(TaskType))]
    public Task<IGraphActionResult> ChangeStatus(ChangeTaskStatusInput input)
    {
        if (!TryGetCompanyId(out var companyId) || !TryGetUserId(out var userId))
            return Unauthenticated();

        if (!Enum.IsDefined(typeof(TaskStatusTypeEnum), input.Status))
            return BadInput("Invalid task status.");

        return ValidateInputModel(() => _services
            .ChangeTaskStatusAsync(input.TaskId, companyId, userId, (TaskStatusTypeEnum)input.Status)
            .MapAsync(Resolve));
    }

    private Task<IGraphActionResult> Unauthenticated() =>
        Task.FromResult(Error(ErrorCodes.Unauthenticated, ErrorCodes.Unauthenticated));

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
