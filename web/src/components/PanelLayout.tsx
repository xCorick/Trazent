import {
  BarChartOutlined,
  CarryOutOutlined,
  DashboardOutlined,
  DownOutlined,
  EnvironmentOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuOutlined,
  PictureOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Alert, App, Button, Drawer, Dropdown, Grid, Layout, Menu } from 'antd';
import type { MenuProps } from 'antd';
import { useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Logo, UserAvatar } from '@/atoms';
import { env } from '@/config/env';
import { useAuth } from '@/context/AuthContext';
import { useCompany } from '@/context/CompanyContext';
import { useOfflineSync, useOnlineStatus, useQueuedTasks } from '@/features/offline';
import { paths } from '@/routes/paths';
import { Role } from '@/types';
import { roleLabel } from '@/utils/format';

/** El menú depende del rol: el administrador ve además la sección de administración. */
function menuFor(code: string, role?: Role): MenuProps['items'] {
  const operationItems: NonNullable<MenuProps['items']> = [
    { key: paths.panel(code), icon: <DashboardOutlined />, label: 'Inicio' },
    { key: paths.panelTasks(code), icon: <CarryOutOutlined />, label: 'Tareas' },
    { key: paths.panelEvidences(code), icon: <PictureOutlined />, label: 'Evidencias' },
    { key: paths.panelReports(code), icon: <BarChartOutlined />, label: 'Reportes' },
  ];
  if (role !== Role.Admin) return operationItems;
  const adminItems: NonNullable<MenuProps['items']> = [
    { key: paths.panelUsers(code), icon: <TeamOutlined />, label: 'Usuarios' },
    { key: paths.panelSites(code), icon: <EnvironmentOutlined />, label: 'Sitios y geocercas' },
  ];
  return [
    { type: 'group', key: 'operation', label: 'Operación', children: operationItems },
    { type: 'group', key: 'admin', label: 'Administración', children: adminItems },
  ];
}

/** Estructura del panel web: menú lateral en escritorio y cajón en móvil. */
export function PanelLayout() {
  const screens = Grid.useBreakpoint();
  const isDesktop = Boolean(screens.lg);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const { modal } = App.useApp();
  const online = useOnlineStatus();
  const queued = useQueuedTasks();
  // Envía las tareas guardadas sin conexión al recuperarla, en cualquier pantalla del panel.
  useOfflineSync();
  const { code } = useCompany();
  const menuItems = useMemo(() => menuFor(code, user?.role), [code, user?.role]);

  const menuKeys = [
    paths.panelTasks(code),
    paths.panelEvidences(code),
    paths.panelReports(code),
    paths.panelUsers(code),
    paths.panelSites(code),
  ];
  const selectedKey = menuKeys.find((key) => pathname.startsWith(key)) ?? paths.panel(code);

  const handleMenu: MenuProps['onClick'] = ({ key }) => {
    navigate(key);
    setDrawerOpen(false);
  };

  const userMenu: MenuProps = {
    items: [
      { key: 'password', icon: <KeyOutlined />, label: 'Cambiar contraseña' },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Cerrar sesión', danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'password') navigate(paths.changePassword(code));
      if (key !== 'logout') return;
      const signOut = () => logout().then(() => navigate(paths.login(code), { replace: true }));
      const pending = queued.filter((item) => !item.lastError).length;
      if (pending === 0) {
        void signOut();
        return;
      }
      // Las tareas en cola se quedan en este equipo y se envían cuando la misma cuenta vuelva a entrar.
      modal.confirm({
        title: 'Tienes tareas sin enviar',
        content: `${pending} tarea${pending === 1 ? '' : 's'} creada${pending === 1 ? '' : 's'} sin conexión todavía no llega${
          pending === 1 ? '' : 'n'
        } a la API. Se quedarán en este equipo y se enviarán cuando vuelvas a iniciar sesión con tu cuenta.`,
        okText: 'Cerrar sesión',
        cancelText: 'Volver',
        onOk: signOut,
      });
    },
  };

  const navigation = (
    <div className="tz-sider">
      <div className="tz-sider__brand">
        <Logo variant="light" size={34} />
      </div>
      <Menu theme="dark" mode="inline" items={menuItems} selectedKeys={[selectedKey]} onClick={handleMenu} />
      <div className="tz-sider__footer">{env.useMocks ? 'Panel web · Datos simulados' : `Empresa: ${code}`}</div>
    </div>
  );

  return (
    <Layout className="tz-panel">
      {isDesktop ? (
        <Layout.Sider width={248} className="tz-panel__sider">
          {navigation}
        </Layout.Sider>
      ) : (
        <Drawer
          placement="left"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          width={264}
          closable={false}
          className="tz-panel__drawer"
          styles={{ body: { padding: 0 } }}
        >
          {navigation}
        </Drawer>
      )}

      <Layout>
        <Layout.Header className="tz-panel__header">
          {!isDesktop && (
            <Button type="text" icon={<MenuOutlined />} onClick={() => setDrawerOpen(true)} aria-label="Abrir menú" />
          )}
          {!isDesktop && <Logo size={28} />}
          <div className="tz-panel__header-spacer" />
          {user && (
            <Dropdown menu={userMenu} trigger={['click']} placement="bottomRight">
              <button type="button" className="tz-user-chip">
                <UserAvatar name={user.fullName} size={34} variant="solid" />
                <span className="tz-user-chip__text">
                  <strong>{user.fullName}</strong>
                  <small>{roleLabel(user.role)}</small>
                </span>
                <DownOutlined className="tz-user-chip__caret" />
              </button>
            </Dropdown>
          )}
        </Layout.Header>
        <Layout.Content className="tz-panel__content">
          {!online && (
            <Alert
              type="warning"
              showIcon
              banner
              className="tz-offline-banner"
              message="Sin conexión"
              description="Puedes seguir asignando tareas: se guardan en este equipo y se envían solas al volver la conexión. Revisar evidencias, asistencias y usuarios necesita conexión."
            />
          )}
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
