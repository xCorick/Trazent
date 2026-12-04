import type { User } from '@/types';
import { ApiError } from './apiError';
import { USER_FIELDS } from './fragments';
import { gql } from './gql';
import { tokenStorage } from './tokenStorage';
import type { StoredSession } from './tokenStorage';
import { postGraphql } from './transport';

/**
 * Sesión del panel: empresa activa, renovación de tokens y aviso cuando la sesión termina.
 * La empresa activa la fija la ruta `/:empresa` (D-23); los tokens viven en tokenStorage.
 */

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

interface AuthSessionPayload {
  accessToken: string;
  refreshToken: string;
  mustChangePassword: boolean;
  user: User;
}

/** Margen antes del vencimiento para renovar el access token sin esperar al error. */
const REFRESH_MARGIN_MS = 30_000;

let activeCompanyCode: string | null = null;
let refreshing: Promise<StoredSession> | null = null;
const expiredListeners = new Set<() => void>();

export const session = {
  /** Empresa de la ruta actual. La usa el login, que todavía no tiene sesión guardada. */
  setActiveCompany(code: string | null) {
    activeCompanyCode = code;
  },

  /** Empresa con la que viaja cada petición: la de la sesión guardada o, sin sesión, la de la ruta. */
  companyCode(): string | null {
    return tokenStorage.read()?.companyCode ?? activeCompanyCode;
  },

  /** Guarda la respuesta de login o refresh como la sesión de una empresa. */
  save(companyCode: string, payload: AuthSessionPayload): StoredSession {
    const stored: StoredSession = { companyCode, ...payload };
    tokenStorage.write(stored);
    return stored;
  },

  /**
   * Pide tokens nuevos con el refresh token guardado. Si ya hay una renovación en curso, reutiliza esa,
   * porque el refresh token rota: dos renovaciones en paralelo harían fallar la segunda.
   */
  refresh(): Promise<StoredSession> {
    refreshing ??= (async () => {
      const current = tokenStorage.read();
      if (!current) throw new ApiError('UNAUTHENTICATED', 401, 'UNAUTHENTICATED');
      const data = await postGraphql<{ auth: { refresh: AuthSessionPayload } }>(
        REFRESH,
        { refreshToken: current.refreshToken },
        { companyCode: current.companyCode },
      );
      return session.save(current.companyCode, data.auth.refresh);
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  },

  /** Access token vigente; si está por vencer, lo renueva antes de usarlo. */
  async validAccessToken(): Promise<string | null> {
    const current = tokenStorage.read();
    if (!current) return null;
    const expiresAt = tokenExpiry(current.accessToken);
    if (expiresAt !== null && expiresAt - Date.now() < REFRESH_MARGIN_MS) {
      return (await session.refresh()).accessToken;
    }
    return current.accessToken;
  },

  /** Borra la sesión local y avisa a la interfaz para que vuelva al login. */
  expire() {
    tokenStorage.clear();
    expiredListeners.forEach((listener) => listener());
  },

  onExpired(listener: () => void): () => void {
    expiredListeners.add(listener);
    return () => expiredListeners.delete(listener);
  },
};

/** Vencimiento del JWT en milisegundos (claim `exp`), o null si no se puede leer. */
function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: number }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}
