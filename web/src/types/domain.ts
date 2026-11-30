/**
 * Modelos del dominio, con la misma forma que devuelve la API GraphQL.
 * Rol y estatus de usuario llegan como texto (enums de GraphQL); el resto de los enums
 * llegan como número, con el mismo valor (smallint) que la base de datos.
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
  CheckIn = 0,
  CheckOut = 1,
}

export enum GeofenceStatus {
  Inside = 0,
  Outside = 1,
  Unknown = 2,
}

export enum SyncStatus {
  Online = 0,
  SyncedFromOffline = 1,
}

export enum TaskStatus {
  Pending = 0,
  InProgress = 1,
  Completed = 2,
  Cancelled = 3,
}

export enum ReviewStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2,
}

export enum VerificationMethod {
  AppEvidence = 0,
  InPerson = 1,
  Other = 2,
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
  evidenceCount: number;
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
