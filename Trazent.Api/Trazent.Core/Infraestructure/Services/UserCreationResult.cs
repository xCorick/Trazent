using Trazent.Infraestructure.Common.Entities;

namespace Trazent.Core.Infraestructure.Services;

public sealed class UserCreationResult
{
    public Users User { get; init; } = new();
    public string TemporaryPassword { get; init; } = string.Empty;
}
