import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useCompany } from '@/context/CompanyContext';
import type { Role } from '@/types';
import { paths } from './paths';

interface RequireRoleProps {
  roles: Role[];
  children: ReactNode;
}

/** Protege una ruta: exige sesión, contraseña definitiva y uno de los roles indicados. */
export function RequireRole({ roles, children }: RequireRoleProps) {
  const { user, mustChangePassword } = useAuth();
  const { code } = useCompany();
  const location = useLocation();

  if (!user) return <Navigate to={paths.login(code)} replace state={{ from: location.pathname }} />;
  if (mustChangePassword) return <Navigate to={paths.changePassword(code)} replace />;
  if (!roles.includes(user.role)) return <Navigate to={paths.panel(code)} replace />;
  return <>{children}</>;
}
