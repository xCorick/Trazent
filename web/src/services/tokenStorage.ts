import type { User } from '@/types';

/** Sesión guardada en el navegador. Pertenece a una sola empresa (D-24). */
export interface StoredSession {
  companyCode: string;
  accessToken: string;
  refreshToken: string;
  mustChangePassword: boolean;
  user: User;
}

const KEY = 'trazent.session';

export const tokenStorage = {
  read(): StoredSession | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const session = JSON.parse(raw) as Partial<StoredSession>;
      // Sesiones guardadas antes de multiempresa no traen la empresa: se descartan.
      if (!session.companyCode || !session.refreshToken || !session.user) return null;
      return session as StoredSession;
    } catch {
      return null;
    }
  },
  write(session: StoredSession) {
    try {
      localStorage.setItem(KEY, JSON.stringify(session));
    } catch {
      // Navegación privada o almacenamiento bloqueado: la sesión dura lo que la pestaña.
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nada que limpiar.
    }
  },
  getAccessToken(): string | null {
    return tokenStorage.read()?.accessToken ?? null;
  },
};
