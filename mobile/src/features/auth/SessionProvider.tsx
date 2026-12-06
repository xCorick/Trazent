import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { cancelAllReminders } from '@/device/reminders';
import { authService, deviceService } from '@/services';
import { ApiError } from '@/services/apiError';
import { companyStorage } from '@/services/companyStorage';
import { SESSION_EXPIRED_MESSAGE, isSessionRejected, session as apiSession } from '@/services/session';
import { tokenStorage } from '@/services/tokenStorage';
import { Role } from '@/types';
import type { ChangePasswordRequest, LoginRequest, User } from '@/types';

interface SessionContextValue {
  user: User | null;
  /** true mientras se lee y valida la sesión guardada al abrir la app. */
  restoring: boolean;
  /** true si entró con una contraseña temporal: solo puede ver la pantalla para cambiarla. */
  mustChangePassword: boolean;
  /** Aviso para el login, por ejemplo «Tu sesión expiró…». */
  notice: string | null;
  login: (request: LoginRequest) => Promise<User>;
  changePassword: (request: ChangePasswordRequest) => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/** true si el teléfono tiene red. Ante la duda (estado desconocido) se intenta. */
async function hasNetwork(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);

  // Cualquier petición cuya renovación rechace la API cierra la sesión (services/graphql.ts).
  useEffect(
    () =>
      apiSession.onExpired(() => {
        void cancelAllReminders().catch(() => undefined);
        queryClient.clear();
        setMustChangePassword(false);
        setUser(null);
        setNotice(SESSION_EXPIRED_MESSAGE);
      }),
    [queryClient],
  );

  useEffect(() => {
    const restore = async () => {
      const [, stored] = await Promise.all([companyStorage.load(), tokenStorage.read()]);
      if (!stored) return;

      let current = stored;
      // Con red, se valida la sesión y se trae el usuario actualizado (nombre, especialidad, estado).
      if (await hasNetwork()) {
        try {
          current = (await authService.refreshSession()) ?? stored;
        } catch (error) {
          if (isSessionRejected(error)) {
            // La API ya no acepta la sesión: se pide iniciar sesión.
            await tokenStorage.clear();
            setNotice(SESSION_EXPIRED_MESSAGE);
            return;
          }
          // Sin red real o servidor caído: se conserva la sesión para trabajar sin conexión.
        }
      }

      authService.restoreSession(current.user);
      setMustChangePassword(Boolean(current.mustChangePassword));
      setUser(current.user);
    };

    restore()
      .catch(() => undefined) // Sesión ilegible: se pide iniciar sesión de nuevo.
      .finally(() => setRestoring(false));
  }, []);

  const login = useCallback(async (request: LoginRequest) => {
    setNotice(null);
    const response = await authService.login(request);
    // La API acepta a cualquier rol; la app es solo para contratistas.
    if (response.user.role !== Role.Contractor) {
      throw new ApiError('Esta app es para contratistas. Administradores y supervisores usan el panel web.', 403);
    }
    await tokenStorage.write(response);
    setMustChangePassword(Boolean(response.mustChangePassword));
    setUser(response.user);
    return response.user;
  }, []);

  const changePassword = useCallback(async (request: ChangePasswordRequest) => {
    const current = await tokenStorage.read();
    if (!current) throw new ApiError(SESSION_EXPIRED_MESSAGE, 401, 'UNAUTHENTICATED');
    const renewed = await authService.changePassword(request, current);
    await tokenStorage.write(renewed);
    setMustChangePassword(Boolean(renewed.mustChangePassword));
    setUser(renewed.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      // Antes de auth.logout, que invalida el token de acceso. Si falla (sin red), se cierra la sesión igual.
      await deviceService.unregisterCurrentToken();
    } catch {
      // Sin red o sin la operación en la API: se cierra la sesión igual.
    }
    try {
      await authService.logout();
    } catch {
      // Sin red también se puede cerrar sesión en el teléfono.
    } finally {
      // Los recordatorios de tareas eran de este usuario: no deben llegarle al siguiente.
      await cancelAllReminders().catch(() => undefined);
      await tokenStorage.clear();
      queryClient.clear();
      setMustChangePassword(false);
      setNotice(null);
      setUser(null);
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({ user, restoring, mustChangePassword, notice, login, changePassword, logout }),
    [user, restoring, mustChangePassword, notice, login, changePassword, logout],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession debe usarse dentro de <SessionProvider>.');
  return context;
}
