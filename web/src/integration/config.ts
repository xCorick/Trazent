/**
 * Configuración de las pruebas de integración (la llena vitest.integration.config.ts).
 *
 * Las pruebas CON sesión crean registros (sitio, contratista, tarea). Por eso solo se ejecutan
 * contra una base de pruebas: la API en localhost (como en GitHub Actions) o, a propósito,
 * con INTEGRATION_ALLOW_WRITES=true. Contra producción solo corren las pruebas sin sesión.
 */
const env = import.meta.env;

export const apiUrl: string = env.VITE_API_URL ?? '';
export const companyCode: string = env.INTEGRATION_COMPANY;
export const admin = {
  email: env.INTEGRATION_ADMIN_EMAIL as string,
  password: env.INTEGRATION_ADMIN_PASSWORD as string,
};

const isLocalApi = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(apiUrl);

/** true si hay administrador de pruebas y la API es de pruebas: se activan las pruebas con sesión. */
export const canUseTestDatabase =
  Boolean(admin.email && admin.password) && (isLocalApi || env.INTEGRATION_ALLOW_WRITES === 'true');

/** Sufijo único por ejecución para no chocar con datos de ejecuciones anteriores. */
export const runId = Date.now().toString(36);
