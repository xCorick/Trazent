import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authService } from '@/features/auth';
import { clearQueryCache } from '@/features/offline';
import { ApiError } from '@/services/apiError';
import { mocksEnabled } from '@/services/mode';
import { session } from '@/services/session';
import { tokenStorage } from '@/services/tokenStorage';
import { Role } from '@/types';
import type { ChangePasswordRequest, LoginRequest, User } from '@/types';

interface AuthContextValue {
  user: User | null;
  /** Empresa a la que pertenece la sesión (D-24). */
  companyCode: string | null;
  /** true mientras el usuario no cambie su contraseña temporal (D-17, D-25). */
  mustChangePassword: boolean;
  /** true mientras se valida con la API la sesión guardada al abrir el panel. */
  restoring: boolean;
  isAuthenticated: boolean;
  login: (request: LoginRequest) => Promise<User>;
  logout: () => Promise<void>;
  changePassword: (request: ChangePasswordRequest) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthState {
  user: User | null;
  companyCode: string | null;
  mustChangePassword: boolean;
}

const signedOut: AuthState = { user: null, companyCode: null, mustChangePassword: false };

function storedState(): AuthState {
  const stored = tokenStorage.read();
  if (!stored) return signedOut;
  return { user: stored.user, companyCode: stored.companyCode, mustChangePassword: stored.mustChangePassword };
}

/** Borra las copias de catálogos y de consultas que se guardan para trabajar sin conexión (features/offline). */
function clearCatalogSnapshots() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('trazent.cache.'))
      .forEach((key) => localStorage.removeItem(key));
    clearQueryCache(localStorage);
  } catch {
    // Sin almacenamiento disponible no hay nada que borrar.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() => (mocksEnabled ? storedState() : signedOut));
  // Con la API real, la sesión guardada se valida con auth.refresh antes de mostrar el panel.
  const [restoring, setRestoring] = useState(() => !mocksEnabled && tokenStorage.read() !== null);

  const clearSession = useCallback(() => {
    tokenStorage.clear();
    queryClient.clear();
    clearCatalogSnapshots();
    setState(signedOut);
  }, [queryClient]);

  // Restaurar la sesión al abrir el panel: renueva los tokens y trae el usuario actualizado de la base.
  useEffect(() => {
    if (mocksEnabled) {
      const stored = tokenStorage.read();
      if (stored) authService.restoreSession(stored.user);
      return;
    }
    if (!tokenStorage.read()) return;
    let cancelled = false;
    session
      .refresh()
      .then((stored) => {
        if (!cancelled) {
          setState({
            user: stored.user,
            companyCode: stored.companyCode,
            mustChangePassword: stored.mustChangePassword,
          });
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Sin red se conserva la sesión guardada; cualquier otro error significa que ya no es válida.
        if (error instanceof ApiError && error.code === 'NETWORK') setState(storedState());
        else {
          tokenStorage.clear();
          queryClient.clear();
          clearCatalogSnapshots();
        }
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });
    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  // Si una renovación falla a mitad del trabajo, la sesión termina y las rutas protegidas mandan al login.
  useEffect(
    () =>
      session.onExpired(() => {
        queryClient.clear();
        clearCatalogSnapshots();
        setState(signedOut);
      }),
    [queryClient],
  );

  const login = useCallback(async (request: LoginRequest) => {
    const response = await authService.login(request);
    const stored = session.save(request.companyCode, response);

    if (response.user.role === Role.Contractor) {
      // El panel es para administradores y supervisores; el contratista usa la app móvil (D-19).
      try {
        await authService.logout();
      } catch {
        // La sesión local se borra de todas formas.
      }
      tokenStorage.clear();
      throw new ApiError('Los contratistas registran su trabajo en la app móvil de Trazent.', 403, 'FORBIDDEN');
    }

    setState({ user: stored.user, companyCode: stored.companyCode, mustChangePassword: stored.mustChangePassword });
    return stored.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Con el token vencido o revocado la API rechaza el logout; la sesión local se borra igual.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const changePassword = useCallback(async (request: ChangePasswordRequest) => {
    await authService.changePassword(request);
    if (mocksEnabled) {
      const stored = tokenStorage.read();
      if (stored) tokenStorage.write({ ...stored, mustChangePassword: false });
      setState((current) => ({ ...current, mustChangePassword: false }));
      return;
    }
    // El token actual todavía dice «debe cambiar contraseña»: se pide uno nuevo.
    const stored = await session.refresh();
    setState({ user: stored.user, companyCode: stored.companyCode, mustChangePassword: stored.mustChangePassword });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      restoring,
      isAuthenticated: state.user !== null,
      login,
      logout,
      changePassword,
    }),
    [state, restoring, login, logout, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
  return context;
}
