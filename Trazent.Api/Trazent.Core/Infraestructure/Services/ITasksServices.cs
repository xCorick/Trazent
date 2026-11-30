using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;
using Trazent.Infraestructure.Models;

namespace Trazent.Core.Infraestructure.Services
{
    public interface ITasksServices
    {
        Task<IResult<Tasks>> CreateTaskAsync(Tasks task);
        Task<IResult<List<Tasks>>> GetTasksByCompanyAsync(Guid companyId, TaskStatusTypeEnum? status = null, Guid? assignedToId = null);
        Task<IResult<List<Tasks>>> GetMyTasksAsync(Guid userId);
        Task<IResult<Tasks>> GetTaskByIdAsync(Guid id, Guid companyId, Guid? assignedToId = null);
        Task<IResult<Tasks>> ChangeTaskStatusAsync(Guid id, Guid companyId, Guid changedById, TaskStatusTypeEnum status);
    }
}
