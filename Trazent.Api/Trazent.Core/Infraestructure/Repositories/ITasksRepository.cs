using Trazent.Infraestructure.Common.Entities;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Core.Infraestructure.Repositories
{
    public interface ITasksRepository : IRepositoryBase
    {
        Task<(Guid Id, bool IsDuplicate)> CreateTaskAsync(Tasks task);
        Task<Guid?> GetTaskIdByClientIdAsync(Guid clientId, Guid companyId);
        Task<List<Tasks>> GetTasksByCompanyAsync(Guid companyId, TaskStatusTypeEnum? status = null, Guid? assignedToId = null);
        Task<List<Tasks>> GetMyTasksAsync(Guid userId);
        Task<Tasks?> GetTaskByIdAsync(Guid id, Guid companyId, Guid? assignedToId = null);
        Task ChangeTaskStatusAsync(Guid id, Guid companyId, Guid changedById, TaskStatusTypeEnum status);
    }
}
