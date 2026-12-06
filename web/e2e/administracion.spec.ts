import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { crearSitio, crearTarea, crearUsuario } from './api';
import { ADMIN, EMPRESA, ejecucion, ejecucionLetras, iniciarSesion, SUPERVISOR } from './datos';

/**
 * Pruebas de SISTEMA de administración y seguimiento (CP-S19…CP-S26) con DATOS REALES.
 * Cada prueba crea sus propios registros a través de la API real (e2e/api.ts) y después los
 * usa desde el panel, como lo haría el administrador o el supervisor.
 */

const exito = (page: Page, texto: string | RegExp) => page.locator('.ant-message-notice', { hasText: texto });

/** Con muchos usuarios la tabla se pagina: se busca a la persona, como lo haría el administrador. */
const buscarUsuario = (page: Page, correo: string) => page.getByPlaceholder('Buscar por nombre o correo').fill(correo);

/** Escapa un texto para usarlo dentro de una expresión regular. */
const re = (texto: string) => new RegExp(texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

test.describe('Panel web Trazent — administración y seguimiento (sistema, datos reales)', () => {
  test('CP-S19: el administrador edita los datos de un contratista', async ({ page }) => {
    const nombre = `Mario Editado ${ejecucionLetras}`;
    const correo = `mario.${ejecucion}@pruebas.trazent.mx`;
    await crearUsuario({ fullName: nombre, email: correo, role: 'CONTRACTOR' });
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/usuarios`);
    await buscarUsuario(page, correo);

    await page.getByRole('button', { name: `Editar a ${nombre}` }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Especialidad').fill('Plomería');
    await modal.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(exito(page, 'Usuario actualizado.')).toBeVisible();
    await expect(page.getByRole('row', { name: re(nombre) })).toContainText(/plomería/i);
  });

  test('CP-S20: un usuario desactivado ya no puede iniciar sesión hasta que lo reactivan', async ({
    page,
    browser,
  }) => {
    const nombre = `Rosa Inactiva ${ejecucionLetras}`;
    const correo = `rosa.${ejecucion}@pruebas.trazent.mx`;
    const { temporaryPassword } = await crearUsuario({ fullName: nombre, email: correo, role: 'SUPERVISOR' });
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/usuarios`);
    await buscarUsuario(page, correo);

    await page.getByRole('switch', { name: `Desactivar a ${nombre}` }).click();
    await expect(exito(page, `${nombre} fue desactivado.`)).toBeVisible();

    // En otro navegador, la persona intenta entrar con su contraseña: la API la rechaza.
    const otro = await browser.newPage();
    await otro.goto(`/${EMPRESA}/login`);
    await otro.getByLabel('Correo electrónico').fill(correo);
    await otro.getByLabel('Contraseña').fill(temporaryPassword);
    await otro.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(otro.locator('.tz-login-form__alert')).toBeVisible();
    await expect(otro).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
    await otro.close();

    await page.getByRole('switch', { name: `Activar a ${nombre}` }).click();
    await expect(exito(page, `${nombre} puede volver a iniciar sesión.`)).toBeVisible();
  });

  test('CP-S21: el administrador edita la dirección de un sitio', async ({ page }) => {
    const nombre = `Taller Oriente ${ejecucion}`;
    await crearSitio(nombre);
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/sitios`);

    const tarjeta = page.locator('.tz-site-card', { hasText: nombre });
    await tarjeta.getByRole('button', { name: 'Editar' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Dirección').fill('Av. Reforma 455, Hermosillo');
    await modal.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(exito(page, 'Sitio actualizado.')).toBeVisible();
    await expect(tarjeta).toContainText(/Av\. Reforma 455/i);
  });

  test('CP-S22: el administrador asigna un contratista a un sitio y después lo quita', async ({ page }) => {
    const nombre = `Almacén Poniente ${ejecucion}`;
    await crearSitio(nombre);
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/sitios`);

    const tarjeta = page.locator('.tz-site-card', { hasText: nombre });
    await tarjeta.getByRole('button', { name: /Contratistas/ }).click();
    const modal = page.getByRole('dialog', { name: `Contratistas de ${nombre}` });
    await expect(modal.getByText('Sin contratistas asignados')).toBeVisible();

    await modal.locator('.tz-assign__select').click();
    await page.locator('.ant-select-dropdown:visible .ant-select-item-option', { hasText: 'Ana Torres' }).click();
    await modal.getByRole('button', { name: 'Asignar' }).click();
    await expect(exito(page, `Ana Torres ya puede checar en ${nombre}.`)).toBeVisible();
    await expect(modal.locator('.tz-assign__item', { hasText: 'Ana Torres' })).toBeVisible();

    await modal.getByRole('button', { name: 'Quitar a Ana Torres del sitio' }).click();
    await page.locator('.ant-popconfirm').getByRole('button', { name: 'Quitar' }).click();
    await expect(exito(page, `Ana Torres ya no puede checar en ${nombre}.`)).toBeVisible();
    await expect(modal.getByText('Sin contratistas asignados')).toBeVisible();
  });

  test('CP-S23: un sitio desactivado pasa a «Inactivos» y se puede volver a activar', async ({ page }) => {
    const nombre = `Patio Sur ${ejecucion}`;
    await crearSitio(nombre);
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/sitios`);

    await page.locator('.tz-site-card', { hasText: nombre }).getByRole('switch', { name: 'Desactivar sitio' }).click();
    await expect(exito(page, `${nombre} fue desactivado.`)).toBeVisible();
    await expect(page.locator('.tz-site-card', { hasText: nombre })).toHaveCount(0); // el filtro inicial es «Activos»

    await page.getByText('Inactivos', { exact: true }).click();
    const tarjeta = page.locator('.tz-site-card', { hasText: nombre });
    await expect(tarjeta).toContainText('Inactivo');
    await tarjeta.getByRole('switch', { name: 'Activar sitio' }).click();
    await expect(exito(page, `${nombre} está activo.`)).toBeVisible();
  });

  test('CP-S24: el supervisor cancela una tarea y la vuelve a abrir', async ({ page }) => {
    const titulo = `Pintura de barandal ${ejecucion}`;
    await crearTarea(titulo, 'ana.torres@pruebas.trazent.mx', 'Planta Norte');
    await iniciarSesion(page, SUPERVISOR);
    await page.goto(`/${EMPRESA}/panel/tareas`);

    const acciones = page.getByRole('button', { name: re(`Acciones de la tarea ${titulo}`) });
    await acciones.click();
    await page.getByRole('menuitem', { name: 'Cancelar tarea' }).click();
    await page.locator('.ant-modal-confirm').getByRole('button', { name: 'Cancelar tarea' }).click();
    await expect(exito(page, 'Tarea cancelada.')).toBeVisible();

    await page.getByText('Canceladas', { exact: true }).click();
    await expect(page.getByRole('row', { name: re(titulo) })).toContainText('Cancelada');

    await acciones.click();
    await page.getByRole('menuitem', { name: 'Reabrir tarea' }).click();
    await page.locator('.ant-modal-confirm').getByRole('button', { name: 'Reabrir tarea' }).click();
    await expect(exito(page, 'Tarea reabierta.')).toBeVisible();
    await page.getByText('Pendientes', { exact: true }).click();
    await expect(page.getByRole('row', { name: re(titulo) })).toBeVisible();
  });

  test('CP-S25: el buscador de usuarios filtra por nombre o correo', async ({ page }) => {
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/usuarios`);

    await page.getByPlaceholder('Buscar por nombre o correo').fill('carlos.ruiz');

    await expect(page.getByRole('row', { name: /Carlos Ruiz/i })).toBeVisible();
    await expect(page.getByRole('row', { name: /Laura Méndez/i })).toHaveCount(0);
  });

  test('CP-S26: en su primer inicio de sesión, un supervisor nuevo crea su contraseña y entra al panel', async ({
    page,
  }) => {
    // ERROR CONOCIDO de la app (encontrado con estas pruebas): la función change_user_password de la base
    // revoca los refresh tokens y después la web (AuthContext.changePassword) intenta renovar la sesión
    // con el token revocado → «Tu sesión expiró». La contraseña SÍ cambia, pero el usuario no entra.
    // Es la misma causa que IT-M05 en la app móvil. Al corregirlo, Playwright marcará esta prueba como
    // «pasó inesperadamente»: entonces hay que quitar esta línea.
    test.fail(true, 'Error conocido: al crear la contraseña en el primer inicio de sesión la sesión se cierra.');
    const correo = `pedro.${ejecucion}@pruebas.trazent.mx`;
    const { temporaryPassword } = await crearUsuario({
      fullName: `Pedro Nuevo ${ejecucionLetras}`,
      email: correo,
      role: 'SUPERVISOR',
    });

    await page.goto(`/${EMPRESA}/login`);
    await page.getByLabel('Correo electrónico').fill(correo);
    await page.getByLabel('Contraseña').fill(temporaryPassword);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/cambiar-contrasena$`));
    await expect(page.getByRole('heading', { name: 'Crea tu contraseña' })).toBeVisible();
    await page.getByLabel('Contraseña temporal').fill(temporaryPassword);
    await page.getByLabel('Contraseña nueva', { exact: true }).fill(`Pedro-Clave-${ejecucion}!`);
    await page.getByLabel('Confirma la contraseña nueva').fill(`Pedro-Clave-${ejecucion}!`);
    await page.getByRole('button', { name: 'Guardar contraseña' }).click();

    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/panel$`), { timeout: 20_000 });
    await expect(page.getByRole('main').getByText(/Hola, Pedro/)).toBeVisible();
  });
});
