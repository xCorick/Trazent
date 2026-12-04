import { expect, test } from '@playwright/test';

/**
 * Casos de prueba de sistema del panel web (modo simulado, empresa "demo").
 * Cada caso corresponde a un requisito del PROJECT_CONTEXT y se reporta en el documento.
 */
const EMPRESA = 'demo';

test.describe('Panel web Trazent — pruebas de sistema', () => {
  test('CP-S01: una ruta protegida sin sesión redirige al inicio de sesión', async ({ page }) => {
    await page.goto(`/${EMPRESA}/panel`);
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
  });

  test('CP-S02: el administrador inicia sesión y llega al panel', async ({ page }) => {
    await page.goto(`/${EMPRESA}/login`);
    await page.getByLabel('Correo electrónico').fill('admin@trazent.mx');
    await page.getByLabel('Contraseña').fill('demo1234');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel`), { timeout: 15_000 });
  });

  test('CP-S03: credenciales incorrectas muestran un mensaje de error', async ({ page }) => {
    await page.goto(`/${EMPRESA}/login`);
    await page.getByLabel('Correo electrónico').fill('admin@trazent.mx');
    await page.getByLabel('Contraseña').fill('incorrecta');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page.getByRole('alert')).toContainText('incorrectos');
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
  });

  test('CP-S04: el supervisor puede abrir la sección de tareas', async ({ page }) => {
    await page.goto(`/${EMPRESA}/login`);
    await page.getByLabel('Correo electrónico').fill('supervisor@trazent.mx');
    await page.getByLabel('Contraseña').fill('demo1234');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel`), { timeout: 15_000 });

    await page.goto(`/${EMPRESA}/panel/tareas`);
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel/tareas$`));
  });

  test('CP-S05: el supervisor no puede entrar a usuarios (solo administrador)', async ({ page }) => {
    await page.goto(`/${EMPRESA}/login`);
    await page.getByLabel('Correo electrónico').fill('supervisor@trazent.mx');
    await page.getByLabel('Contraseña').fill('demo1234');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel`), { timeout: 15_000 });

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
