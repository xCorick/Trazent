import { Spin } from 'antd';
import { createContext, useContext, useEffect } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { paths } from '@/routes/paths';
import { session } from '@/services/session';
import { isValidCompanyCode } from '@/utils/companyCode';
import { NotFoundView } from '@/views/NotFoundView';
import { useAuth } from './AuthContext';

interface CompanyContextValue {
  /** Código de la empresa de la ruta (`/:empresa`). */
  code: string;
}

const CompanyContext = createContext<CompanyContextValue | null>(null);

/**
 * Ruta `/:empresa` (D-23): valida el código, lo hace la empresa activa de las peticiones y
 * cierra la sesión si pertenece a otra empresa (D-24).
 */
export function CompanyRoute() {
  const { empresa } = useParams();
  const { user, companyCode, logout } = useAuth();
  const navigate = useNavigate();
  const code = isValidCompanyCode(empresa) ? empresa : null;
  const otherCompany = Boolean(code && user && companyCode && companyCode !== code);

  useEffect(() => {
    session.setActiveCompany(code);
    return () => session.setActiveCompany(null);
  }, [code]);

  useEffect(() => {
    if (otherCompany && code) {
      void logout().then(() => navigate(paths.login(code), { replace: true }));
    }
  }, [otherCompany, code, logout, navigate]);

  if (!code) return <NotFoundView />;
  if (otherCompany) {
    return (
      <div className="tz-center-screen">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <CompanyContext.Provider value={{ code }}>
      <Outlet />
    </CompanyContext.Provider>
  );
}

export function useCompany(): CompanyContextValue {
  const context = useContext(CompanyContext);
  if (!context) throw new Error('useCompany debe usarse dentro de la ruta /:empresa.');
  return context;
}
