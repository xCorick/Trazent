import { env } from '@/config/env';
import { mockApi } from '@/mocks/mockApi';
import { TaskStatus } from '@/types';
import type {
  Attendance,
  ChangePasswordRequest,
  CheckInRequest,
  Evidence,
  LoginRequest,
  LoginResponse,
  RegisterDeviceTokenRequest,
  Site,
  Task,
  UploadEvidenceRequest,
  User,
  AttendanceType,
  GeofenceStatus,
  ReviewStatus,
  SyncStatus,
  VerificationMethod,
} from '@/types';
import { ApiError } from './apiError';
import { ATTENDANCE_FIELDS, EVIDENCE_FIELDS, SITE_FIELDS, TASK_FIELDS, USER_FIELDS } from './fragments';
import { companyStorage } from './companyStorage';
import { gql, graphql } from './graphql';
import { normalizeSession, session } from './session';
import { uploadImage } from './imageUpload';

/**
 * Capa de servicios de la app. Pantallas, hooks y la cola sin conexión solo usan estos
 * métodos. El contrato GraphQL está en docs/api-graphql.md.
 */
const mocksEnabled = env.useMocks;

const LOGIN = gql`
  mutation Login($input: LoginInput!) {
    auth {
      login(input: $input) {
        accessToken
        refreshToken
        mustChangePassword
        user {
          ...UserFields
        }
      }
    }
  }
  ${USER_FIELDS}
`;

const LOGOUT = gql`
  mutation Logout {
    auth {
      logout
    }
  }
`;

const CHANGE_PASSWORD = gql`
  mutation ChangePassword($input: ChangePasswordInput!) {
    auth {
      changePassword(input: $input)
    }
  }
`;

/**
 * La API responde con códigos (`UNAUTHENTICATED`, `BAD_USER_INPUT`…), no con mensajes para el
 * usuario. Aquí se traducen según la operación; sin red, fetch lanza un TypeError.
 */
function friendlyError(error: unknown, messages: Partial<Record<number, string>>): unknown {
  if (!(error instanceof ApiError)) {
    return new ApiError('No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.', 0, 'NETWORK');
  }
  // Sin red o tiempo agotado: transport.ts ya trae un mensaje para el usuario.
  if (error.code === 'NETWORK' || error.code === 'TIMEOUT') return error;
  const message = messages[error.status];
  return message ? new ApiError(message, error.status) : error;
}

export const authService = {
  login: async (input: LoginRequest): Promise<LoginResponse> => {
    if (mocksEnabled) return mockApi.auth.login(input);
    // El encabezado X-Company-Code debe ir desde esta primera petición.
    await companyStorage.save(input.companyCode);
    try {
      const data = await graphql<{ auth: { login: LoginResponse } }>(LOGIN, { input }, { auth: false });
      return normalizeSession(data.auth.login);
    } catch (error) {
      throw friendlyError(error, {
        401: 'Correo o contraseña incorrectos.',
        404: 'No encontramos esa empresa. Revisa el código de empresa.',
        422: 'Revisa el código de empresa, tu correo y tu contraseña.',
      });
    }
  },
  /**
   * Cambia la contraseña temporal. El token actual sigue marcado con must_change_password,
   * así que después se renueva la sesión para obtener uno limpio (session.refresh la guarda).
   */
  changePassword: async (input: ChangePasswordRequest, current: LoginResponse): Promise<LoginResponse> => {
    if (mocksEnabled) return { ...current, mustChangePassword: false };
    try {
      await graphql(CHANGE_PASSWORD, { input });
    } catch (error) {
      throw friendlyError(error, { 422: 'La contraseña actual no es correcta.' });
    }
    return session.refresh();
  },
  /**
   * Valida la sesión guardada al abrir la app y trae el usuario actualizado (nombre, especialidad,
   * estado). Con datos simulados no hay nada que renovar.
   */
  refreshSession: async (): Promise<LoginResponse | null> => {
    if (mocksEnabled) return null;
    return session.refresh();
  },
  logout: async (): Promise<void> => {
    if (mocksEnabled) return mockApi.auth.logout();
    await graphql(LOGOUT);
  },
  restoreSession: (user: User) => {
    if (mocksEnabled) mockApi.auth.restore(user.id);
  },
};

const ACTIVE_SITES = gql`
  query ActiveSites {
    sites {
      active {
        ...SiteFields
      }
    }
  }
  ${SITE_FIELDS}
`;

export const catalogService = {
  sites: async (): Promise<Site[]> => {
    if (mocksEnabled) return mockApi.catalogs.sites();
    return (await graphql<{ sites: { active: Site[] } }>(ACTIVE_SITES)).sites.active;
  },
};

const MY_TASKS = gql`
  query MyTasks {
    tasks {
      mine {
        ...TaskFields
      }
    }
  }
  ${TASK_FIELDS}
`;

const TASK_BY_ID = gql`
  query TaskById($id: ID!) {
    tasks {
      byId(id: $id) {
        ...TaskFields
      }
    }
  }
  ${TASK_FIELDS}
`;

/** La API manda el estado como texto (`PENDING`); la app lo usa como número (TaskStatus.Pending = 0). */
const TASK_STATUS_BY_NAME: Record<string, TaskStatus> = {
  PENDING: TaskStatus.Pending,
  IN_PROGRESS: TaskStatus.InProgress,
  COMPLETED: TaskStatus.Completed,
  CANCELLED: TaskStatus.Cancelled,
};

function normalizeTask(task: Task): Task {
  const status = task.status as TaskStatus | string;
  return {
    ...task,
    status: typeof status === 'string' ? (TASK_STATUS_BY_NAME[status] ?? Number(status)) : status,
  };
}

export const taskService = {
  mine: async (): Promise<Task[]> => {
    if (mocksEnabled) return mockApi.tasks.mine();
    return (await graphql<{ tasks: { mine: Task[] } }>(MY_TASKS)).tasks.mine.map(normalizeTask);
  },
  get: async (id: string): Promise<Task> => {
    if (mocksEnabled) return mockApi.tasks.get(id);
    return normalizeTask((await graphql<{ tasks: { byId: Task } }>(TASK_BY_ID, { id })).tasks.byId);
  },
};

/**
 * La API manda y recibe los enums de GraphQL por nombre (`CHECK_IN`, `PENDING`…); la app
 * los usa como número. `fromName` convierte las respuestas y `toName` los inputs.
 */
function fromName<T extends number>(names: readonly string[], value: unknown): T {
  if (typeof value === 'number') return value as T;
  const index = names.indexOf(String(value));
  return (index >= 0 ? index : Number(value)) as T;
}
function fromOptionalName<T extends number>(names: readonly string[], value: unknown): T | undefined {
  return value === null || value === undefined ? undefined : fromName<T>(names, value);
}

const ATTENDANCE_TYPE_NAMES = ['CHECK_IN', 'CHECK_OUT'] as const;
const GEOFENCE_NAMES = ['INSIDE', 'OUTSIDE', 'UNKNOWN'] as const;
const SYNC_NAMES = ['ONLINE', 'SYNCED_FROM_OFFLINE'] as const;
const REVIEW_NAMES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
const VERIFICATION_NAMES = ['APP_EVIDENCE', 'IN_PERSON', 'OTHER'] as const;

function normalizeEvidence(evidence: Evidence): Evidence {
  return { ...evidence, reviewStatus: fromName<ReviewStatus>(REVIEW_NAMES, evidence.reviewStatus) };
}

function normalizeAttendance(attendance: Attendance): Attendance {
  return {
    ...attendance,
    type: fromName<AttendanceType>(ATTENDANCE_TYPE_NAMES, attendance.type),
    geofenceStatus: fromName<GeofenceStatus>(GEOFENCE_NAMES, attendance.geofenceStatus),
    syncStatus: fromName<SyncStatus>(SYNC_NAMES, attendance.syncStatus),
    reviewStatus: fromOptionalName<ReviewStatus>(REVIEW_NAMES, attendance.reviewStatus),
    verificationMethod: fromOptionalName<VerificationMethod>(VERIFICATION_NAMES, attendance.verificationMethod),
  };
}

const EVIDENCES_BY_TASK = gql`
  query EvidencesByTask($taskId: ID!) {
    evidences {
      byTask(taskId: $taskId) {
        ...EvidenceFields
      }
    }
  }
  ${EVIDENCE_FIELDS}
`;

const REGISTER_EVIDENCE = gql`
  mutation RegisterEvidence($input: RegisterEvidenceInput!) {
    evidences {
      register(input: $input) {
        ...EvidenceFields
      }
    }
  }
  ${EVIDENCE_FIELDS}
`;

export const evidenceService = {
  byTask: async (taskId: string): Promise<Evidence[]> => {
    if (mocksEnabled) return mockApi.evidences.byTask(taskId);
    return (await graphql<{ evidences: { byTask: Evidence[] } }>(EVIDENCES_BY_TASK, { taskId })).evidences.byTask.map(
      normalizeEvidence,
    );
  },
  /** Sube la foto a Cloudinary y registra la evidencia con su public_id. */
  upload: async (request: UploadEvidenceRequest): Promise<Evidence> => {
    if (mocksEnabled) return mockApi.evidences.upload(request);
    const fileKey = await uploadImage('EVIDENCE', request.clientId, request.fileUri);
    const { fileUri: _fileUri, ...fields } = request;
    const data = await graphql<{ evidences: { register: Evidence } }>(REGISTER_EVIDENCE, {
      input: { ...fields, fileKey },
    });
    return normalizeEvidence(data.evidences.register);
  },
};

const MY_ATTENDANCES = gql`
  query MyAttendances {
    attendances {
      mine {
        ...AttendanceFields
      }
    }
  }
  ${ATTENDANCE_FIELDS}
`;

const REGISTER_ATTENDANCE = gql`
  mutation RegisterAttendance($input: RegisterAttendanceInput!) {
    attendances {
      register(input: $input) {
        ...AttendanceFields
      }
    }
  }
  ${ATTENDANCE_FIELDS}
`;

/**
 * Salida sin entrada abierta en el mismo sitio: la API (validación propuesta a María) responde
 * BAD_USER_INPUT con «No hay una entrada abierta en este sitio». Se acepta también en inglés,
 * como llegan otros mensajes de la API. Es 422 (no se reintenta): en la cola sin conexión queda
 * como rechazado en Perfil con este mensaje.
 */
const NO_OPEN_CHECK_IN = /entrada abierta|open check-?in/i;

function translateAttendanceError(error: unknown): unknown {
  if (error instanceof ApiError && error.code === 'BAD_USER_INPUT' && NO_OPEN_CHECK_IN.test(error.message)) {
    return new ApiError('No hay una entrada abierta en este sitio.', 422, 'BAD_USER_INPUT');
  }
  return error;
}

export const attendanceService = {
  mine: async (): Promise<Attendance[]> => {
    if (mocksEnabled) return mockApi.attendances.mine();
    return (await graphql<{ attendances: { mine: Attendance[] } }>(MY_ATTENDANCES)).attendances.mine.map(
      normalizeAttendance,
    );
  },
  /** Sube la foto a Cloudinary y registra la asistencia con su public_id. */
  checkIn: async (request: CheckInRequest): Promise<Attendance> => {
    if (mocksEnabled) return mockApi.attendances.checkIn(request);
    const photoKey = await uploadImage('ATTENDANCE', request.clientId, request.photoUri);
    const { photoUri: _photoUri, ...fields } = request;
    try {
      const data = await graphql<{ attendances: { register: Attendance } }>(REGISTER_ATTENDANCE, {
        // La API espera el enum por nombre (CHECK_IN / CHECK_OUT), no el número.
        input: { ...fields, type: ATTENDANCE_TYPE_NAMES[fields.type], photoKey },
      });
      return normalizeAttendance(data.attendances.register);
    } catch (error) {
      throw translateAttendanceError(error);
    }
  },
};

const REGISTER_DEVICE_TOKEN = gql`
  mutation RegisterDeviceToken($input: RegisterDeviceTokenInput!) {
    devices {
      registerToken(input: $input)
    }
  }
`;

const UNREGISTER_DEVICE_TOKEN = gql`
  mutation UnregisterDeviceToken($token: String!) {
    devices {
      unregisterToken(token: $token)
    }
  }
`;

/** Último token de Expo Push registrado en este teléfono, para quitarlo al cerrar sesión. */
let registeredToken: string | null = null;

export const deviceService = {
  /** Guarda el token de Expo Push del teléfono para recibir notificaciones. */
  registerToken: async (input: RegisterDeviceTokenRequest): Promise<void> => {
    // Se recuerda aunque la API falle: al cerrar sesión se intenta quitar de todos modos.
    registeredToken = input.token;
    if (mocksEnabled) return;
    await graphql(REGISTER_DEVICE_TOKEN, { input });
  },
  /**
   * Quita de la API el token del teléfono. Se llama antes de auth.logout: si no, el siguiente
   * usuario del teléfono recibiría las notificaciones del anterior.
   */
  unregisterCurrentToken: async (): Promise<void> => {
    const token = registeredToken;
    registeredToken = null;
    if (!token || mocksEnabled) return;
    await graphql(UNREGISTER_DEVICE_TOKEN, { token });
  },
};
