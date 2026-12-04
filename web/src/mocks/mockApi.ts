import dayjs from 'dayjs';
import { ApiError } from '@/services/apiError';
import { GeofenceStatus, ReviewStatus, Role, TaskStatus, UserStatus } from '@/types';
import type {
  Attendance,
  AttendanceReportQuery,
  ChangePasswordRequest,
  ChangeTaskStatusRequest,
  CreateTaskRequest,
  CreateUserRequest,
  CreateUserResponse,
  DashboardSummary,
  Evidence,
  EvidenceQuery,
  LoginRequest,
  LoginResponse,
  ReviewAttendanceRequest,
  ReviewEvidenceRequest,
  SaveSiteRequest,
  Site,
  SiteAssignment,
  SiteAssignmentRequest,
  Task,
  TaskQuery,
  UpdateSiteRequest,
  UpdateUserRequest,
  User,
} from '@/types';
import { MOCK_COMPANY_CODE, attendances, evidences, sites, tasks, users } from './db';
import type { MockTask, MockUser } from './db';

/**
 * API simulada: misma forma que los servicios reales, con una pequeña espera
 * para que la interfaz muestre sus estados de carga.
 */

const SESSION_KEY = 'trazent.mock.userId';
const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));
const clone = <T>(value: T): T => structuredClone(value);
function toUser(mockUser: MockUser): User {
  const { password, mustChangePassword, ...user } = mockUser;
  void password; // La contraseña nunca sale de la "base de datos".
  void mustChangePassword;
  return user;
}

/** Asignaciones de contratistas a sitios (en memoria, como el resto de los datos simulados). */
const siteAssignments: SiteAssignment[] = [];

const ROLE_ORDER: Record<Role, number> = { [Role.Admin]: 0, [Role.Supervisor]: 1, [Role.Contractor]: 2 };

function readSessionUserId(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionUserId(id: string | null) {
  try {
    if (id) sessionStorage.setItem(SESSION_KEY, id);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Sin almacenamiento disponible: la sesión simulada vive solo en memoria.
  }
}

let currentUserId: string | null = readSessionUserId();

function currentUser(): MockUser {
  const user = users.find((u) => u.id === currentUserId);
  if (!user) throw new ApiError('La sesión expiró. Inicia sesión de nuevo.', 401);
  return user;
}

function requireAdmin(): MockUser {
  const user = currentUser();
  if (user.role !== Role.Admin) throw new ApiError('Solo el administrador puede hacer esto.', 403);
  return user;
}

function assertUniqueEmail(email: string, exceptId?: string) {
  const taken = users.some((u) => u.id !== exceptId && u.email.toLowerCase() === email.trim().toLowerCase());
  if (taken) throw new ApiError('Ya existe un usuario con ese correo.', 409);
}

function assertSite({ latitude, longitude, radiusMeters }: Partial<SaveSiteRequest>) {
  if (latitude !== undefined && (latitude < -90 || latitude > 90)) throw new ApiError('Latitud no válida.', 400);
  if (longitude !== undefined && (longitude < -180 || longitude > 180)) throw new ApiError('Longitud no válida.', 400);
  if (radiusMeters !== undefined && (radiusMeters < 20 || radiusMeters > 2000)) {
    throw new ApiError('El radio debe estar entre 20 y 2000 metros.', 400);
  }
}

const temporaryPassword = () => `Tz-${Math.random().toString(36).slice(2, 8)}`;

function findTask(id: string): MockTask {
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new ApiError('La tarea no existe.', 404);
  return task;
}

/** Agrega los conteos de evidencias por estado, como los calcula la API. */
function withCounts(task: MockTask): Task {
  const own = evidences.filter((e) => e.taskId === task.id);
  const count = (status: ReviewStatus) => own.filter((e) => e.reviewStatus === status).length;
  return clone({
    ...task,
    pendingEvidences: count(ReviewStatus.Pending),
    approvedEvidences: count(ReviewStatus.Approved),
    rejectedEvidences: count(ReviewStatus.Rejected),
  });
}

export const mockApi = {
  auth: {
    async login({ companyCode, email, password }: LoginRequest): Promise<LoginResponse> {
      await delay(600);
      if (companyCode !== MOCK_COMPANY_CODE) throw new ApiError('Empresa no encontrada.', 404, 'NOT_FOUND');
      const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user || user.password !== password) {
        throw new ApiError('Correo o contraseña incorrectos.', 401);
      }
      if (user.status !== UserStatus.Active) {
        throw new ApiError('Tu cuenta está desactivada. Contacta al administrador de tu empresa.', 403);
      }
      currentUserId = user.id;
      writeSessionUserId(user.id);
      return {
        accessToken: `mock-access-${user.id}`,
        refreshToken: `mock-refresh-${user.id}`,
        mustChangePassword: Boolean(user.mustChangePassword),
        user: toUser(user),
      };
    },
    async changePassword({ current, new: next }: ChangePasswordRequest): Promise<void> {
      await delay(500);
      const user = currentUser();
      if (user.password !== current) throw new ApiError('La contraseña actual no es correcta.', 422, 'BAD_USER_INPUT');
      if (next.length < 8) throw new ApiError('La contraseña nueva debe tener al menos 8 caracteres.', 422);
      user.password = next;
      user.mustChangePassword = false;
    },
    async logout(): Promise<void> {
      await delay(150);
      currentUserId = null;
      writeSessionUserId(null);
    },
    restore(userId: string) {
      currentUserId = userId;
      writeSessionUserId(userId);
    },
  },

  catalogs: {
    async sites(): Promise<Site[]> {
      await delay();
      return clone(sites.filter((s) => s.isActive));
    },
    async contractors(): Promise<User[]> {
      await delay();
      return users.filter((u) => u.role === Role.Contractor && u.status === UserStatus.Active).map(toUser);
    },
  },

  tasks: {
    async list(query: TaskQuery = {}): Promise<Task[]> {
      await delay();
      return tasks
        .filter((t) => query.status === undefined || t.status === query.status)
        .filter((t) => !query.assignedToId || t.assignedToId === query.assignedToId)
        .sort((a, b) => dayjs(b.createdAt).valueOf() - dayjs(a.createdAt).valueOf())
        .map(withCounts);
    },
    async get(id: string): Promise<Task> {
      await delay();
      return withCounts(findTask(id));
    },
    async create(request: CreateTaskRequest): Promise<Task> {
      await delay(500);
      const creator = currentUser();
      const site = sites.find((s) => s.id === request.siteId);
      const assignee = users.find((u) => u.id === request.assignedToId);
      if (!site || !assignee) throw new ApiError('Sitio o contratista no válido.', 400);
      const task: MockTask = {
        id: `t-${Date.now()}`,
        siteId: site.id,
        siteName: site.name,
        assignedToId: assignee.id,
        assignedToName: assignee.fullName,
        createdByName: creator.fullName,
        title: request.title.trim(),
        description: request.description?.trim() || undefined,
        dueAt: request.dueAt,
        status: TaskStatus.Pending,
        createdAt: new Date().toISOString(),
        evidenceCount: 0,
      };
      tasks.unshift(task);
      return withCounts(task);
    },
    async changeStatus({ taskId, status }: ChangeTaskStatusRequest): Promise<Task> {
      await delay(400);
      const task = findTask(taskId);
      task.status = status;
      task.completedAt = status === TaskStatus.Completed ? new Date().toISOString() : undefined;
      return withCounts(task);
    },
  },

  evidences: {
    async list(query: EvidenceQuery = {}): Promise<Evidence[]> {
      await delay();
      return clone(
        evidences
          .filter((e) => query.status === undefined || e.reviewStatus === query.status)
          .filter((e) => !query.taskId || e.taskId === query.taskId)
          .sort((a, b) => dayjs(b.uploadedAt).valueOf() - dayjs(a.uploadedAt).valueOf()),
      );
    },
    async review({ evidenceId, approve, comment }: ReviewEvidenceRequest): Promise<Evidence> {
      await delay(500);
      const reviewer = currentUser();
      const evidence = evidences.find((e) => e.id === evidenceId);
      if (!evidence) throw new ApiError('La evidencia no existe.', 404);
      if (!approve && !comment?.trim()) {
        throw new ApiError('Un rechazo debe incluir el motivo.', 400);
      }
      evidence.reviewStatus = approve ? ReviewStatus.Approved : ReviewStatus.Rejected;
      evidence.reviewerName = reviewer.fullName;
      evidence.reviewerComment = comment?.trim() || undefined;
      evidence.reviewedAt = new Date().toISOString();
      return clone(evidence);
    },
  },

  attendances: {
    async review({ attendanceId, accept, verificationMethod, comment }: ReviewAttendanceRequest): Promise<Attendance> {
      await delay(500);
      const reviewer = currentUser();
      const attendance = attendances.find((a) => a.id === attendanceId);
      if (!attendance) throw new ApiError('La asistencia no existe.', 404);
      if (!accept && !comment?.trim()) throw new ApiError('Un rechazo debe incluir el motivo.', 400);
      attendance.reviewStatus = accept ? ReviewStatus.Approved : ReviewStatus.Rejected;
      attendance.verificationMethod = verificationMethod;
      attendance.reviewerName = reviewer.fullName;
      attendance.reviewerComment = comment?.trim() || undefined;
      attendance.reviewedAt = new Date().toISOString();
      return clone(attendance);
    },
    async today(): Promise<Attendance[]> {
      await delay();
      return clone(
        attendances
          .filter((a) => dayjs(a.receivedAtServer).isSame(dayjs(), 'day'))
          .sort((a, b) => dayjs(b.receivedAtServer).valueOf() - dayjs(a.receivedAtServer).valueOf()),
      );
    },
  },

  users: {
    async list(): Promise<User[]> {
      await delay();
      requireAdmin();
      return users
        .map(toUser)
        .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.fullName.localeCompare(b.fullName));
    },
    async create(request: CreateUserRequest): Promise<CreateUserResponse> {
      await delay(500);
      const admin = requireAdmin();
      assertUniqueEmail(request.email);
      const password = temporaryPassword();
      const user: MockUser = {
        id: `u-${Date.now()}`,
        companyId: admin.companyId,
        fullName: request.fullName.trim(),
        email: request.email.trim().toLowerCase(),
        role: request.role,
        status: UserStatus.Active,
        phoneNumber: request.phoneNumber?.trim() || undefined,
        specialty: request.role === Role.Contractor ? request.specialty?.trim() || undefined : undefined,
        password,
        mustChangePassword: true,
      };
      users.push(user);
      return { user: toUser(user), temporaryPassword: password };
    },
    async update({ id, ...changes }: UpdateUserRequest): Promise<User> {
      await delay(400);
      const admin = requireAdmin();
      const user = users.find((u) => u.id === id);
      if (!user) throw new ApiError('El usuario no existe.', 404);
      if (id === admin.id && changes.status !== undefined && changes.status !== UserStatus.Active) {
        throw new ApiError('No puedes desactivar tu propia cuenta.', 400);
      }
      if (changes.email) assertUniqueEmail(changes.email, id);
      Object.assign(user, {
        ...changes,
        fullName: changes.fullName?.trim() ?? user.fullName,
        email: changes.email?.trim().toLowerCase() ?? user.email,
      });
      if (user.role !== Role.Contractor) user.specialty = undefined;
      return toUser(user);
    },
  },

  sites: {
    async list(): Promise<Site[]> {
      await delay();
      requireAdmin();
      return clone(
        [...sites]
          .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name))
          .map((site) => ({
            ...site,
            assignedContractors: siteAssignments.filter((a) => a.siteId === site.id).length,
          })),
      );
    },
    async assignments(siteId: string): Promise<SiteAssignment[]> {
      await delay();
      requireAdmin();
      return clone(siteAssignments.filter((a) => a.siteId === siteId));
    },
    async assign({ siteId, userId }: SiteAssignmentRequest): Promise<void> {
      await delay(400);
      const admin = requireAdmin();
      const user = users.find((u) => u.id === userId && u.role === Role.Contractor);
      if (!sites.some((s) => s.id === siteId) || !user) throw new ApiError('Sitio o contratista no válido.', 400);
      if (siteAssignments.some((a) => a.siteId === siteId && a.userId === userId)) return;
      siteAssignments.push({
        id: `sa-${Date.now()}`,
        siteId,
        userId,
        fullName: user.fullName,
        email: user.email,
        userStatus: user.status,
        assignedById: admin.id,
        assignedByName: admin.fullName,
        assignedAt: new Date().toISOString(),
      });
    },
    async unassign({ siteId, userId }: SiteAssignmentRequest): Promise<void> {
      await delay(300);
      requireAdmin();
      const index = siteAssignments.findIndex((a) => a.siteId === siteId && a.userId === userId);
      if (index >= 0) siteAssignments.splice(index, 1);
    },
    async create(request: SaveSiteRequest): Promise<Site> {
      await delay(500);
      requireAdmin();
      assertSite(request);
      const site: Site = {
        id: `s-${Date.now()}`,
        name: request.name.trim(),
        address: request.address?.trim() || undefined,
        latitude: request.latitude,
        longitude: request.longitude,
        radiusMeters: Math.round(request.radiusMeters),
        isActive: true,
      };
      sites.push(site);
      return clone(site);
    },
    async update({ id, ...changes }: UpdateSiteRequest): Promise<Site> {
      await delay(400);
      requireAdmin();
      assertSite(changes);
      const site = sites.find((s) => s.id === id);
      if (!site) throw new ApiError('El sitio no existe.', 404);
      Object.assign(site, changes);
      if (changes.name) {
        tasks.filter((t) => t.siteId === id).forEach((t) => (t.siteName = site.name));
      }
      return clone(site);
    },
  },

  reports: {
    async attendance({ from, to, siteId, userId }: AttendanceReportQuery): Promise<Attendance[]> {
      await delay(500);
      const start = dayjs(from).startOf('day');
      const end = dayjs(to).endOf('day');
      return clone(
        attendances
          .filter((a) => {
            const received = dayjs(a.receivedAtServer);
            return !received.isBefore(start) && !received.isAfter(end);
          })
          .filter((a) => !siteId || a.siteId === siteId)
          .filter((a) => !userId || a.userId === userId)
          .sort((a, b) => dayjs(b.receivedAtServer).valueOf() - dayjs(a.receivedAtServer).valueOf()),
      );
    },
  },

  dashboard: {
    async summary(): Promise<DashboardSummary> {
      await delay();
      const todays = attendances.filter((a) => dayjs(a.receivedAtServer).isSame(dayjs(), 'day'));
      return {
        attendancesToday: todays.length,
        insideGeofence: todays.filter((a) => a.geofenceStatus === GeofenceStatus.Inside).length,
        requiresReview: todays.filter((a) => a.requiresReview && a.reviewStatus === ReviewStatus.Pending).length,
        pendingAttendances: todays.filter((a) => a.reviewStatus === ReviewStatus.Pending).length,
        pendingEvidences: evidences.filter((e) => e.reviewStatus === ReviewStatus.Pending).length,
        activeTasks: tasks.filter((t) => t.status === TaskStatus.Pending || t.status === TaskStatus.InProgress).length,
      };
    },
  },
};
