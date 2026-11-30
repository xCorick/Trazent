import { Spin } from 'antd';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PanelLayout } from '@/components';
import { useAuth } from '@/context/AuthContext';
import { CompanyRoute, useCompany } from '@/context/CompanyContext';
import { Role } from '@/types';
import { ChangePasswordView } from '@/views/auth/ChangePasswordView';
import { CompanyPickerView } from '@/views/auth/CompanyPickerView';
import { LoginView } from '@/views/auth/LoginView';
import { NotFoundView } from '@/views/NotFoundView';
import { DashboardView } from '@/views/panel/DashboardView';
import { EvidencesView } from '@/views/panel/EvidencesView';
import { ReportsView } from '@/views/panel/ReportsView';
import { SitesView } from '@/views/panel/SitesView';
import { TasksView } from '@/views/panel/TasksView';
import { UsersView } from '@/views/panel/UsersView';
import { RequireRole } from './RequireRole';
import { paths } from './paths';

/** `/:empresa` sin más ruta: al panel si hay sesión, si no al login. */
function CompanyIndex() {
  const { user } = useAuth();
  const { code } = useCompany();
  return <Navigate to={user ? paths.panel(code) : paths.login(code)} replace />;
}

export function AppRouter() {
  const { restoring } = useAuth();

  if (restoring) {
    return (
      <div className="tz-center-screen">
        <Spin size="large" tip="Restaurando tu sesión…">
          <div className="tz-spin-box" />
        </Spin>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path={paths.root} element={<CompanyPickerView />} />

        <Route path="/:empresa" element={<CompanyRoute />}>
          <Route index element={<CompanyIndex />} />
          <Route path="login" element={<LoginView />} />
          <Route path="cambiar-contrasena" element={<ChangePasswordView />} />

          <Route
            path="panel"
            element={
              <RequireRole roles={[Role.Admin, Role.Supervisor]}>
                <PanelLayout />
              </RequireRole>
            }
          >
            <Route index element={<DashboardView />} />
            <Route path="tareas" element={<TasksView />} />
            <Route path="evidencias" element={<EvidencesView />} />
            <Route path="reportes" element={<ReportsView />} />
            <Route
              path="usuarios"
              element={
                <RequireRole roles={[Role.Admin]}>
                  <UsersView />
                </RequireRole>
              }
            />
            <Route
              path="sitios"
              element={
                <RequireRole roles={[Role.Admin]}>
                  <SitesView />
                </RequireRole>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundView />} />
      </Routes>
    </BrowserRouter>
  );
}
