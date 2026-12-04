/**
 * Modelos del dominio, con la misma forma que devuelve la API GraphQL.
 * Todos los enums llegan como texto (enums de GraphQL: `ADMIN`, `IN_PROGRESS`…), con el nombre que
 * tienen en la API (D-29). En la base de datos siguen guardándose como número (smallint).
 */

export enum Role {
  Admin = 'ADMIN',
  Supervisor = 'SUPERVISOR',
  Contractor = 'CONTRACTOR',
}

export enum UserStatus {
  Active = 'ACTIVE',
  Inactive = 'INACTIVE',
  Suspended = 'SUSPENDED',
}

export enum AttendanceType {
  CheckIn = 'CHECK_IN',
  CheckOut = 'CHECK_OUT',
}

export enum GeofenceStatus {
  Inside = 'INSIDE',
  Outside = 'OUTSIDE',
  Unknown = 'UNKNOWN',
}

export enum SyncStatus {
  Online = 'ONLINE',
  SyncedFromOffline = 'SYNCED_FROM_OFFLINE',
}

export enum TaskStatus {
  Pending = 'PENDING',
  InProgress = 'IN_PROGRESS',
  Completed = 'COMPLETED',
  Cancelled = 'CANCELLED',
}

export enum ReviewStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
}

export enum VerificationMethod {
  AppEvidence = 'APP_EVIDENCE',
  InPerson = 'IN_PERSON',
  Other = 'OTHER',
}

export interface User {
  id: string;
  companyId: string;
  fullName: string;
  role: Role;
  status: UserStatus;
  email: string;
  phoneNumber?: string;
  /** Solo contratistas (tabla contractors). */
  specialty?: string;
}

export interface Site {
  id: string;
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  isActive: boolean;
  /** Contratistas asignados al sitio (la API lo calcula; los datos simulados no siempre lo traen). */
  assignedContractors?: number;
}

/**
 * Asignación de un contratista a un sitio (D-15): solo en los sitios asignados puede checar entrada
 * y salida desde la app móvil. Es independiente de las tareas.
 */
export interface SiteAssignment {
  id: string;
  siteId: string;
  userId: string;
  fullName: string;
  email: string;
  userStatus: UserStatus;
  assignedById: string;
  assignedByName: string;
  assignedAt: string;
}

export interface Attendance {
  id: string;
  clientId: string;
  userId: string;
  userName: string;
  siteId: string;
  siteName: string;
  type: AttendanceType;
  capturedAtDevice: string;
  receivedAtServer: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  distanceMeters: number;
  isMocked: boolean;
  photoUrl: string;
  geofenceStatus: GeofenceStatus;
  syncStatus: SyncStatus;
  requiresReview: boolean;
  /** Revisión plana (D-20): 0 pendiente, 1 aceptada, 2 rechazada. */
  reviewStatus: ReviewStatus;
  verificationMethod?: VerificationMethod;
  reviewerName?: string;
  reviewerComment?: string;
  reviewedAt?: string;
}

export interface Task {
  id: string;
  siteId: string;
  siteName: string;
  assignedToId: string;
  assignedToName: string;
  createdByName: string;
  title: string;
  description?: string;
  dueAt?: string;
  status: TaskStatus;
  createdAt: string;
  /** Fecha en que se marcó como completada; vacía si no lo está. */
  completedAt?: string;
  evidenceCount: number;
  pendingEvidences: number;
  approvedEvidences: number;
  rejectedEvidences: number;
}

export interface Evidence {
  id: string;
  clientId: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  userName: string;
  fileUrl: string;
  comment?: string;
  capturedAtDevice: string;
  uploadedAt: string;
  reviewStatus: ReviewStatus;
  reviewerName?: string;
  reviewerComment?: string;
  reviewedAt?: string;
}

export interface DashboardSummary {
  attendancesToday: number;
  insideGeofence: number;
  /** Asistencias dudosas sin revisar (requires_review). */
  requiresReview: number;
  /** Todas las asistencias pendientes de revisión (D-27). */
  pendingAttendances: number;
  pendingEvidences: number;
  activeTasks: number;
}
