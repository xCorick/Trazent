import type { ReviewStatus, Role, TaskStatus, User, UserStatus, VerificationMethod } from './domain';

/** Contratos de entrada y salida de la API. */

export interface LoginRequest {
  /** Código de la empresa (ruta `/:empresa`); la API elige con él la base de datos. */
  companyCode: string;
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  /** true si el usuario entró con contraseña temporal y debe cambiarla (D-17, D-25). */
  mustChangePassword: boolean;
  user: User;
}

export interface ChangePasswordRequest {
  current: string;
  new: string;
}

export interface TaskQuery {
  status?: TaskStatus;
  assignedToId?: string;
}

/** Completar, cancelar o reabrir una tarea (solo administrador y supervisor). */
export interface ChangeTaskStatusRequest {
  taskId: string;
  status: TaskStatus;
}

/** Asignar o quitar a un contratista de un sitio (solo administrador). */
export interface SiteAssignmentRequest {
  siteId: string;
  userId: string;
}

export interface CreateTaskRequest {
  siteId: string;
  assignedToId: string;
  title: string;
  description?: string;
  dueAt?: string;
}

export interface EvidenceQuery {
  status?: ReviewStatus;
  taskId?: string;
}

/** Aceptar o rechazar una asistencia que requiere revisión (fuera de geocerca, poco precisa o GPS simulado). */
export interface ReviewAttendanceRequest {
  attendanceId: string;
  accept: boolean;
  verificationMethod: VerificationMethod;
  /** Obligatorio al rechazar; máximo 500 caracteres. */
  comment?: string;
}

export interface ReviewEvidenceRequest {
  evidenceId: string;
  approve: boolean;
  comment?: string;
}

export interface CreateUserRequest {
  fullName: string;
  email: string;
  role: Role;
  phoneNumber?: string;
  /** Solo contratistas. */
  specialty?: string;
}

export interface CreateUserResponse {
  user: User;
  /** Contraseña temporal que el administrador entrega al usuario. */
  temporaryPassword: string;
}

export interface UpdateUserRequest extends Partial<CreateUserRequest> {
  id: string;
  status?: UserStatus;
}

export interface SaveSiteRequest {
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface UpdateSiteRequest extends Partial<SaveSiteRequest> {
  id: string;
  isActive?: boolean;
}

export interface AttendanceReportQuery {
  /** Fecha inicial (YYYY-MM-DD), incluida. */
  from: string;
  /** Fecha final (YYYY-MM-DD), incluida. */
  to: string;
  siteId?: string;
  userId?: string;
}
