/**
 * Configuración de las pruebas de integración (la llena vitest.integration.config.ts).
 *
 * Las pruebas CON sesión crean registros (contratista, sitio, tarea) y cambian una contraseña.
 * Por eso solo se ejecutan contra una base de pruebas: la API en localhost (como en GitHub Actions)
 * o, a propósito, con INTEGRATION_ALLOW_WRITES=true. Contra producción solo corren las pruebas sin sesión.
 */
export const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
export const companyCode = process.env.INTEGRATION_COMPANY ?? 'pruebas';
export const admin = {
  email: process.env.INTEGRATION_ADMIN_EMAIL ?? '',
  password: process.env.INTEGRATION_ADMIN_PASSWORD ?? '',
};

const isLocalApi = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(apiUrl);

/** true si hay administrador de pruebas y la API es de pruebas: se activan las pruebas con sesión. */
export const canUseTestDatabase =
  Boolean(admin.email && admin.password) && (isLocalApi || process.env.INTEGRATION_ALLOW_WRITES === 'true');

/** Sufijo único por ejecución para no chocar con datos de ejecuciones anteriores. */
export const runId = Date.now().toString(36);
