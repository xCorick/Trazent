import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Cuentas y datos REALES de la base de pruebas. Los crea la API con scripts/pruebas/sembrar-datos.mjs
 * (y el administrador inicial con .github/scripts/seed-integracion-apps.mjs). Se pueden cambiar con
 * variables de entorno para correr contra otra base.
 */
export const EMPRESA = process.env.E2E_EMPRESA ?? 'pruebas';
export const ADMIN = {
  correo: process.env.E2E_ADMIN_CORREO ?? 'admin.apps@trazent.mx',
  clave: process.env.E2E_ADMIN_CLAVE ?? 'Integracion-Apps-2026!',
};
export const SUPERVISOR = {
  correo: process.env.E2E_SUPERVISOR_CORREO ?? 'laura.mendez@pruebas.trazent.mx',
  clave: process.env.E2E_USUARIOS_CLAVE ?? 'Trazent-Pruebas-2026!',
};

/** Sufijo único por ejecución: lo que crea una prueba no choca con ejecuciones anteriores. */
export const ejecucion = Date.now().toString(36);

/** El mismo sufijo solo con letras, para campos que no aceptan números (nombres de personas). */
export const ejecucionLetras = ejecucion.replace(/\d/g, (d) => 'abcdefghij'[Number(d)]);

export async function iniciarSesion(page: Page, cuenta: { correo: string; clave: string }) {
  await page.goto(`/${EMPRESA}/login`);
  await page.getByLabel('Correo electrónico').fill(cuenta.correo);
  await page.getByLabel('Contraseña').fill(cuenta.clave);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel$`), { timeout: 20_000 });
}
