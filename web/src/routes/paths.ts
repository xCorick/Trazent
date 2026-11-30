/**
 * Rutas del panel. Todas viven bajo la empresa (`/:empresa/...`, D-23), excepto la raíz,
 * donde se escribe el código de la empresa.
 */
export const paths = {
  root: '/',
  company: (code: string) => `/${code}`,
  login: (code: string) => `/${code}/login`,
  changePassword: (code: string) => `/${code}/cambiar-contrasena`,
  panel: (code: string) => `/${code}/panel`,
  panelTasks: (code: string) => `/${code}/panel/tareas`,
  panelEvidences: (code: string) => `/${code}/panel/evidencias`,
  panelReports: (code: string) => `/${code}/panel/reportes`,
  // Solo administrador
  panelUsers: (code: string) => `/${code}/panel/usuarios`,
  panelSites: (code: string) => `/${code}/panel/sitios`,
} as const;
