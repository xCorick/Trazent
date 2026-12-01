import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authService } from '@/services';
import { ApiError } from '@/services/apiError';
import { companyStorage } from '@/services/companyStorage';
import { tokenStorage } from '@/services/tokenStorage';
import { Role } from '@/types';
import type { ChangePasswordRequest, LoginRequest, User } from '@/types';

interface SessionContextValue {
  user: User | null;
  /** true mientras se lee la sesión guardada al abrir la app. */
  restoring: boolean;
  /** true si entró con una contraseña temporal: solo puede ver la pantalla para cambiarla. */
  mustChangePassword: boolean;
  login: (request: LoginRequest) => Promise<User>;
  changePassword: (request: ChangePasswordRequest) => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    Promise.all([companyStorage.load(), tokenStorage.read()])
      .then(([, session]) => {
        if (session) {
          authService.restoreSession(session.user);
          setMustChangePassword(Boolean(session.mustChangePassword));
          setUser(session.user);
        }
      })
      .catch(() => undefined) // Sesión ilegible: se pide iniciar sesión de nuevo.
      .finally(() => setRestoring(false));
  }, []);

  const login = useCallback(async (request: LoginRequest) => {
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
    const session = await tokenStorage.read();
    if (!session) throw new ApiError('Tu sesión venció. Vuelve a iniciar sesión.', 401);
    const renewed = await authService.changePassword(request, session);
    await tokenStorage.write(renewed);
    setMustChangePassword(Boolean(renewed.mustChangePassword));
    setUser(renewed.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Sin red también se puede cerrar sesión en el teléfono.
    } finally {
      await tokenStorage.clear();
      queryClient.clear();
      setMustChangePassword(false);
      setUser(null);
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({ user, restoring, mustChangePassword, login, changePassword, logout }),
    [user, restoring, mustChangePassword, login, changePassword, logout],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession debe usarse dentro de <SessionProvider>.');
  return context;
}
