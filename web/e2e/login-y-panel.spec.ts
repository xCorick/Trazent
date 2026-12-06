import { expect, test } from '@playwright/test';
import { ADMIN, EMPRESA, ejecucion, iniciarSesion, SUPERVISOR } from './datos';

/**
 * Casos de prueba de sistema del panel web contra la API REAL (empresa de pruebas).
 * Cada caso corresponde a un requisito del PROJECT_CONTEXT y se reporta en el documento.
 */
test.describe('Panel web Trazent — pruebas de sistema', () => {
  test('CP-S01: una ruta protegida sin sesión redirige al inicio de sesión', async ({ page }) => {
    await page.goto(`/${EMPRESA}/panel`);
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
  });

  test('CP-S02: el administrador inicia sesión y llega al panel', async ({ page }) => {
    await iniciarSesion(page, ADMIN);
    await expect(page.getByRole('banner')).toContainText('Administrador');
  });

  test('CP-S03: credenciales incorrectas muestran un mensaje de error', async ({ page }) => {
    await page.goto(`/${EMPRESA}/login`);
    // Correo que no existe: así no se bloquea ninguna cuenta real por intentos fallidos.
    await page.getByLabel('Correo electrónico').fill(`nadie.${ejecucion}@trazent.mx`);
    await page.getByLabel('Contraseña').fill('incorrecta');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page.getByRole('alert')).toContainText('incorrectos');
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
  });

  test('CP-S04: el supervisor puede abrir la sección de tareas', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);

    await page.goto(`/${EMPRESA}/panel/tareas`);
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel/tareas$`));
    await expect(page.getByRole('heading', { name: 'Tareas' })).toBeVisible();
  });

  test('CP-S05: el supervisor no puede entrar a usuarios (solo administrador)', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);

    await page.goto(`/${EMPRESA}/panel/usuarios`);
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel$`));
  });

  test('CP-S06: la PWA publica su manifiesto', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest');
    expect(response.ok()).toBeTruthy();
    const manifest = await response.json();
    expect(manifest.name).toBe('Trazent');
  });
});
