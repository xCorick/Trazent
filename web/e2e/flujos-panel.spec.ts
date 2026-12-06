import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { crearTarea } from './api';
import { ADMIN, EMPRESA, ejecucion, ejecucionLetras, iniciarSesion, SUPERVISOR } from './datos';

/**
 * Pruebas de SISTEMA de los flujos principales del panel web (CP-S07…CP-S18) con DATOS REALES:
 * todo lo que se ve y se guarda pasa por la API real y PostgreSQL. Lo que crea cada prueba lleva
 * un sufijo único, así que se pueden repetir sin limpiar la base.
 */

/**
 * Elige una opción de un selector de Ant Design por su etiqueta. La lista solo dibuja las opciones
 * visibles: si hay muchas (p. ej. sitios creados por otras pruebas), se desplaza hasta encontrarla.
 */
async function elegir(page: Page, etiqueta: string, opcion: string) {
  await page.getByLabel(etiqueta).click();
  const lista = page.locator('.ant-select-dropdown:visible').last(); // el anterior puede seguir cerrándose
  const item = lista.locator('.ant-select-item-option', { hasText: opcion }).first();
  for (let intento = 0; intento < 40 && (await item.count()) === 0; intento++) {
    await lista.locator('.rc-virtual-list-holder').hover();
    await page.mouse.wheel(0, 150);
    await page.waitForTimeout(100);
  }
  await item.click();
}

const dialogo = (page: Page) => page.getByRole('dialog');

test.describe('Panel web Trazent — flujos principales (sistema, datos reales)', () => {
  test('CP-S07: desde la raíz se elige la empresa y se llega a su inicio de sesión', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '¿Con qué empresa vas a trabajar?' })).toBeVisible();

    await page.getByPlaceholder('constructora-a').fill(EMPRESA);
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
  });

  test('CP-S08: el dashboard muestra los indicadores del día', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);
    const main = page.getByRole('main');

    await expect(main.getByText('Hola, Laura')).toBeVisible();
    for (const indicador of ['Asistencias de hoy', 'Requieren revisión', 'Evidencias por revisar', 'Tareas activas']) {
      await expect(main.getByText(indicador).first()).toBeVisible();
    }
  });

  test('CP-S09: el supervisor asigna una tarea a un contratista y aparece en la lista', async ({ page }) => {
    const titulo = `Prueba de sistema ${ejecucion}: limpieza de bodega`;
    await iniciarSesion(page, SUPERVISOR);
    await page.goto(`/${EMPRESA}/panel/tareas`);

    await page.getByRole('button', { name: 'Asignar tarea' }).click();
    const modal = dialogo(page);
    await modal.getByLabel('Título').fill(titulo);
    await elegir(page, 'Contratista', 'Ana Torres');
    await elegir(page, 'Sitio', 'Planta Norte');
    await modal.getByRole('button', { name: 'Asignar tarea' }).click();

    await expect(modal).toBeHidden();
    const fila = page.getByRole('row', { name: new RegExp(titulo, 'i') });
    await expect(fila).toBeVisible();
    await expect(fila).toContainText('Ana Torres');
    await expect(fila).toContainText('Pendiente');
  });

  test('CP-S10: las tareas se filtran por estado', async ({ page }) => {
    // Tarea propia, creada por la API real: las nuevas salen primero aunque la lista tenga varias páginas.
    const titulo = `Revisión de extintores ${ejecucion}`;
    await crearTarea(titulo, 'ana.torres@pruebas.trazent.mx', 'Planta Norte');
    const fila = page.getByRole('row', { name: new RegExp(titulo, 'i') });
    await iniciarSesion(page, SUPERVISOR);
    await page.goto(`/${EMPRESA}/panel/tareas`);

    await page.getByText('Pendientes', { exact: true }).click();
    await expect(fila).toBeVisible();

    await page.getByText('Completadas', { exact: true }).click();
    await expect(fila).toHaveCount(0);
  });

  test('CP-S11: rechazar una evidencia exige comentario', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);
    await page.goto(`/${EMPRESA}/panel/evidencias`);
    const pendiente = page
      .getByRole('main')
      .getByRole('button', { name: /Por revisar/ })
      .first();
    test.skip(
      (await pendiente.count()) === 0,
      'No hay evidencias por revisar: súbelas desde la app móvil (requiere Cloudinary en la API).',
    );

    await pendiente.click();
    const modal = dialogo(page);
    await modal.getByRole('button', { name: 'Rechazar' }).click();
    await expect(page.getByText('Escribe el motivo del rechazo', { exact: false })).toBeVisible();

    await modal.getByPlaceholder('Ej. La foto no muestra el área completa.').fill('La foto está borrosa.');
    await modal.getByRole('button', { name: 'Rechazar' }).click();
    await expect(modal).toBeHidden();
  });

  test('CP-S12: el supervisor aprueba una evidencia', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);
    await page.goto(`/${EMPRESA}/panel/evidencias`);
    const pendiente = page
      .getByRole('main')
      .getByRole('button', { name: /Por revisar/ })
      .first();
    test.skip(
      (await pendiente.count()) === 0,
      'No hay evidencias por revisar: súbelas desde la app móvil (requiere Cloudinary en la API).',
    );

    await pendiente.click();
    await dialogo(page).getByRole('button', { name: 'Aprobar' }).click();
    await expect(dialogo(page)).toBeHidden();
  });

  test('CP-S13: una asistencia que requiere revisión se acepta indicando cómo se verificó', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);
    const revisar = page.getByRole('main').getByRole('button', { name: 'Revisar', exact: true }).first();
    test.skip(
      (await revisar.count()) === 0,
      'No hay asistencias por revisar hoy: regístralas desde la app móvil (requiere Cloudinary en la API).',
    );

    await revisar.click();
    const modal = dialogo(page);
    await modal.getByLabel('En persona, en el sitio').check();
    await modal.getByRole('button', { name: 'Aceptar' }).click();
    await expect(modal).toBeHidden();
  });

  test('CP-S14: el reporte de asistencias se exporta como CSV', async ({ page }) => {
    await iniciarSesion(page, SUPERVISOR);
    await page.goto(`/${EMPRESA}/panel/reportes`);
    await expect(page.getByRole('heading', { name: 'Reportes' })).toBeVisible();

    const exportar = page.getByRole('button', { name: 'Exportar CSV' });
    test.skip(
      await exportar.isDisabled(),
      'Todavía no hay asistencias registradas: regístralas desde la app móvil (requiere Cloudinary en la API).',
    );

    const descarga = page.waitForEvent('download');
    await exportar.click();
    const archivo = await descarga;

    expect(archivo.suggestedFilename()).toMatch(/\.csv$/);
    const contenido = Buffer.concat(await (await archivo.createReadStream()).toArray()).toString('utf8');
    expect(contenido).toContain('Contratista');
  });

  test('CP-S15: el administrador da de alta un contratista y recibe su contraseña temporal', async ({ page }) => {
    const correo = `sofia.${ejecucion}@pruebas.trazent.mx`;
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/usuarios`);

    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const modal = dialogo(page);
    await modal.getByLabel('Nombre completo').fill(`Sofía Prueba ${ejecucionLetras}`);
    await modal.getByLabel('Correo electrónico').fill(correo);
    await modal.getByRole('button', { name: 'Crear usuario' }).click();

    await expect(page.locator('.ant-modal-confirm-title', { hasText: 'Usuario creado' })).toBeVisible();
    await expect(page.getByText(/Contraseña temporal: \S+/)).toBeVisible();
    await page.getByRole('button', { name: 'Entendido' }).click();
    // Con muchos usuarios la tabla se pagina: se busca al nuevo, como lo haría el administrador.
    await page.getByPlaceholder('Buscar por nombre o correo').fill(correo);
    await expect(page.getByRole('main').getByText(correo)).toBeVisible();
  });

  test('CP-S16: el administrador crea un sitio con su geocerca', async ({ page }) => {
    const nombre = `Bodega Sur ${ejecucion}`;
    await iniciarSesion(page, ADMIN);
    await page.goto(`/${EMPRESA}/panel/sitios`);
    const contador = page.getByText(/^\d+ sitios?$/);
    await expect(contador).toBeVisible();
    const antes = Number((await contador.textContent())?.match(/\d+/)?.[0]);

    await page.getByRole('button', { name: 'Nuevo sitio' }).click();
    const modal = dialogo(page);
    await modal.getByLabel('Nombre del sitio').fill(nombre);
    await modal.getByRole('button', { name: 'Crear sitio' }).click();

    await expect(modal).toBeHidden();
    await expect(page.getByRole('main').getByText(nombre)).toBeVisible();
    await expect(contador).toHaveText(new RegExp(`^${antes + 1} sitios$`));
  });

  test('CP-S17: cerrar sesión regresa al inicio de sesión y protege el panel', async ({ page }) => {
    await iniciarSesion(page, ADMIN);

    await page.locator('.tz-user-chip').click();
    await page.getByText('Cerrar sesión').click();

    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
    await page.goto(`/${EMPRESA}/panel`);
    await expect(page).toHaveURL(new RegExp(`/${EMPRESA}/login$`));
  });

  test('CP-S18: una dirección que no existe muestra la página de no encontrado', async ({ page }) => {
    await page.goto('/esta/ruta/no/existe');

    await expect(page.getByText(/no (existe|encontr)/i).first()).toBeVisible();
  });
});
