import type { AttendanceType, User } from './domain';

/**
 * Datos que la app maneja para cada operación de la API (contrato en docs/api-graphql.md).
 * Las fotos se guardan como URI local del teléfono hasta que se suben a Cloudinary;
 * a la API solo llega su public_id (photoKey / fileKey).
 */

export interface LoginRequest {
  email: string;
  password: string;
  /** Código de la empresa del contratista; la API lo usa para elegir su base de datos. */
  companyCode: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  /** true si el usuario entró con una contraseña temporal y debe cambiarla antes de seguir. */
  mustChangePassword?: boolean;
  user: User;
}

export interface ChangePasswordRequest {
  current: string;
  new: string;
}

export interface CheckInRequest {
  /** UUID generado en el teléfono: evita duplicados al reintentar. */
  clientId: string;
  siteId: string;
  type: AttendanceType;
  capturedAtDevice: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  isMocked: boolean;
  /** Foto en el teléfono; el servicio la sube a Cloudinary antes de registrar. */
  photoUri: string;
  /** true si se capturó sin conexión y se envía al sincronizar. */
  capturedOffline: boolean;
}

export interface UploadEvidenceRequest {
  clientId: string;
  taskId: string;
  /** Foto en el teléfono; el servicio la sube a Cloudinary antes de registrar. */
  fileUri: string;
  comment?: string;
  capturedAtDevice: string;
}

/**
 * Plataforma del teléfono como la espera la API: el enum `PlatformTypeEnum` de GraphQL viaja por
 * nombre (docs/api-graphql.md), no como número.
 */
export type DevicePlatformName = 'ANDROID' | 'IOS';

export interface RegisterDeviceTokenRequest {
  /** Token de Expo Push Service (ExponentPushToken[...]). */
  token: string;
  platform: DevicePlatformName;
}
