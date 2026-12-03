import { Role, UserStatus } from '@/types';
import type { LoginResponse } from '@/types';
import { ApiError, isRetryable } from './apiError';
import { companyStorage } from './companyStorage';
import { USER_FIELDS } from './fragments';
import { gql } from './gql';
import { tokenStorage } from './tokenStorage';
import { postGraphql } from './transport';

/**
 * Renovación de la sesión con el refresh token. Toma como referencia web/src/services/session.ts.
 * Los tokens viven en tokenStorage (almacén cifrado) y la empresa en companyStorage.
 */

export const SESSION_EXPIRED_MESSAGE = 'Tu sesión expiró. Inicia sesión de nuevo.';

/** Margen antes del vencimiento para renovar el access token sin esperar al error. */
const REFRESH_MARGIN_MS = 30_000;

const REFRESH = gql`
  mutation Refresh($refreshToken: String!) {
    auth {
      refresh(refreshToken: $refreshToken) {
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

/** La API manda los enums como texto (`CONTRACTOR`); la app los usa como número (Role.Contractor = 2). */
const ROLE_BY_NAME: Record<string, Role> = {
  ADMIN: Role.Admin,
  SUPERVISOR: Role.Supervisor,
  CONTRACTOR: Role.Contractor,
};
const STATUS_BY_NAME: Record<string, UserStatus> = {
  ACTIVE: UserStatus.Active,
  INACTIVE: UserStatus.Inactive,
  SUSPENDED: UserStatus.Suspended,
};

/** Respuesta de login o refresh con los enums del usuario ya convertidos a número. */
export function normalizeSession(payload: LoginResponse): LoginResponse {
  const { role, status } = payload.user as { role: Role | string; status: UserStatus | string };
  return {
    ...payload,
    mustChangePassword: Boolean(payload.mustChangePassword),
    user: {
      ...payload.user,
      role: typeof role === 'string' ? (ROLE_BY_NAME[role] ?? Number(role)) : role,
      status: typeof status === 'string' ? (STATUS_BY_NAME[status] ?? Number(status)) : status,
    },
  };
}

/**
 * true si la API rechazó la sesión (refresh token vencido, revocado o ya usado).
 * Sin red, tiempo agotado o falla del servidor no cuentan: la sesión guardada se conserva.
 */
export function isSessionRejected(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.status === 401 || !isRetryable(error);
}

let refreshing: Promise<LoginResponse> | null = null;
const expiredListeners = new Set<() => void>();

export const session = {
  /**
   * Pide tokens nuevos con el refresh token guardado y los guarda. El refresh token rota en cada
   * uso (el anterior deja de servir), así que la renovación es única: si ya hay una en curso,
   * todas las peticiones esperan esa misma llamada.
   */
  refresh(): Promise<LoginResponse> {
    refreshing ??= (async () => {
      const current = await tokenStorage.read();
      if (!current) throw new ApiError(SESSION_EXPIRED_MESSAGE, 401, 'UNAUTHENTICATED');
      const data = await postGraphql<{ auth: { refresh: LoginResponse } }>(
        REFRESH,
        { refreshToken: current.refreshToken },
        { companyCode: companyStorage.get() },
      );
      const renewed = normalizeSession(data.auth.refresh);
      await tokenStorage.write(renewed);
      return renewed;
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  },

  /** Access token vigente; si vence en menos de 30 s, lo renueva antes de usarlo. */
  async validAccessToken(): Promise<string | null> {
    const current = await tokenStorage.read();
    if (!current) return null;
    const expiresAt = tokenExpiry(current.accessToken);
    if (expiresAt !== null && expiresAt - Date.now() < REFRESH_MARGIN_MS) {
      return (await session.refresh()).accessToken;
    }
    return current.accessToken;
  },

  /** Borra la sesión del teléfono y avisa a la interfaz para que vuelva al login. */
  async expire(): Promise<void> {
    await tokenStorage.clear();
    expiredListeners.forEach((listener) => listener());
  },

  onExpired(listener: () => void): () => void {
    expiredListeners.add(listener);
    return () => {
      expiredListeners.delete(listener);
    };
  },
};

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Decodifica base64url a texto. No depende de atob, que no todas las versiones de Hermes traen. */
function decodeBase64Url(input: string): string {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  let bits = 0;
  let buffer = 0;
  let output = '';
  for (const char of base64) {
    const value = BASE64_ALPHABET.indexOf(char);
    if (value < 0) continue; // relleno "=" o caracteres ajenos
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

/** Vencimiento del JWT en milisegundos (claim `exp`), o null si no se puede leer. */
function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const exp = (JSON.parse(decodeBase64Url(payload)) as { exp?: number }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}
