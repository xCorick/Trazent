using System.ComponentModel.DataAnnotations;
using GraphQL.AspNet.Attributes;
using Trazent.Infraestructure.Common.Enums;

namespace Trazent.Api.GraphQL.Types.DevicesType;

[GraphType(InputName = "RegisterDeviceTokenInput", PreventAutoInclusion = true)]
public sealed class RegisterDeviceTokenInput
{
    /// <summary>Expo push token of the phone (ExponentPushToken[...]).</summary>
    [Required]
    public string Token { get; set; } = string.Empty;

    public PlatformTypeEnum Platform { get; set; }
}
