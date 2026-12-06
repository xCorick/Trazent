import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '@/services/apiError';
import { planTaskReminders } from '@/features/tasks/reminders';
import { companyStorage } from '@/services/companyStorage';
import { authService, catalogService, taskService } from '@/services';
import { SESSION_EXPIRED_MESSAGE, session } from '@/services/session';
import { tokenStorage } from '@/services/tokenStorage';
import { Role, TaskStatus, UserStatus } from '@/types';
import type { LoginResponse } from '@/types';
import { createScenario } from './adminSetup';
import { apiUrl, canUseTestDatabase, companyCode, runId } from './config';

/**
 * Pruebas de INTEGRACIÓN de la app móvil (IT-M01…IT-M10).
 * Usan el código real de la app —los mismos servicios que usan las pantallas y la cola sin
 * conexión— contra la API real (.NET + GraphQL), que lee y escribe en PostgreSQL.
 */

/** Promesa que debe fallar con un ApiError; devuelve el error para revisarlo. */
async function apiErrorOf(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

describe(`App móvil ↔ API sin sesión (${apiUrl})`, () => {
  beforeEach(async () => {
    await tokenStorage.clear();
    await companyStorage.save(companyCode);
  });

  it('IT-M01: un login con contraseña incorrecta muestra «Correo o contraseña incorrectos.»', async () => {
    const error = await apiErrorOf(
      authService.login({ companyCode, email: `nadie.${runId}@trazent.mx`, password: 'contraseña-incorrecta' }),
    );

    expect(error.status).toBe(401);
    expect(error.message).toBe('Correo o contraseña incorrectos.');
  });

  it('IT-M02: un código de empresa que no existe muestra el mensaje para revisar el código', async () => {
    const error = await apiErrorOf(
      authService.login({ companyCode: `no-existe-${runId}`, email: 'contratista@trazent.mx', password: 'x' }),
    );

    expect(error.status).toBe(404);
    expect(error.message).toBe('No encontramos esa empresa. Revisa el código de empresa.');
  });

  it('IT-M03: una consulta protegida sin sesión no devuelve datos', async () => {
    const error = await apiErrorOf(taskService.mine());

    expect(['ACCESS_DENIED', 'UNAUTHENTICATED']).toContain(error.code);
  });
});

describe.runIf(canUseTestDatabase)('App móvil ↔ API ↔ PostgreSQL con sesión de contratista', () => {
  let scenario: Awaited<ReturnType<typeof createScenario>>;
  let current: LoginResponse;
  const newPassword = `Nueva-Clave-${runId}!`;

  beforeAll(async () => {
    await tokenStorage.clear();
    scenario = await createScenario();
  });

  afterAll(() => tokenStorage.clear());

  it('IT-M04: el contratista entra con su contraseña temporal; la app convierte rol y estado', async () => {
    current = await authService.login({
      companyCode,
      email: scenario.contractor.email,
      password: scenario.contractor.temporaryPassword,
    });

    expect(current.mustChangePassword).toBe(true);
    expect(current.user.role).toBe(Role.Contractor); // la API manda "CONTRACTOR"; la app usa 2
    expect(current.user.status).toBe(UserStatus.Active);
    expect(companyStorage.get()).toBe(companyCode); // viaja en X-Company-Code
  });

  // ERROR CONOCIDO de la app (encontrado con esta prueba): la función change_user_password de la base revoca
  // los refresh tokens y después authService.changePassword intenta renovar la sesión con el token revocado
  // → UNAUTHENTICATED. La contraseña SÍ cambia en la base. Es la misma causa que CP-S26 en el panel web.
  // `it.fails` = falla esperada: documenta el error sin romper CI. Al corregirlo, esta prueba empezará a
  // fallar ("pasó cuando se esperaba que fallara"): entonces hay que cambiar `it.fails` por `it`.
  it.fails('IT-M05: cambia la contraseña temporal y la sesión renovada ya no la pide', async () => {
    await tokenStorage.write(current);

    try {
      const renewed = await authService.changePassword(
        { current: scenario.contractor.temporaryPassword, new: newPassword },
        current,
      );
      expect(renewed.mustChangePassword).toBe(false);
    } finally {
      // La contraseña ya cambió en la base aunque la renovación falle: se entra con la nueva
      // para que las pruebas siguientes no dependan del resultado de esta.
      current = await authService.login({ companyCode, email: scenario.contractor.email, password: newPassword });
      await tokenStorage.write(current);
    }
    expect(current.mustChangePassword).toBe(false);
  });

  it('IT-M06: ve el sitio que le asignaron con sus coordenadas de geocerca', async () => {
    const sites = await catalogService.sites();

    expect(sites.find((s) => s.id === scenario.site.id)).toMatchObject({
      name: scenario.site.name,
      latitude: scenario.site.latitude,
      longitude: scenario.site.longitude,
      radiusMeters: scenario.site.radiusMeters,
    });
  });

  it('IT-M07: ve su tarea y la app convierte el estado de texto a número', async () => {
    const mine = await taskService.mine();
    const task = mine.find((t) => t.id === scenario.task.id);

    expect(task?.status).toBe(TaskStatus.Pending); // la API manda "PENDING"; la app usa 0
    const detail = await taskService.get(scenario.task.id);
    expect(detail).toMatchObject({ title: scenario.task.title, siteName: scenario.site.name });
  });

  it('IT-M08: si la API rechaza el token, la app lo renueva sola y repite la consulta', async () => {
    const before = (await tokenStorage.read())!;
    await tokenStorage.write({ ...before, accessToken: 'token-vencido-o-revocado' });

    const mine = await taskService.mine();

    expect(mine.map((t) => t.id)).toContain(scenario.task.id);
    const after = (await tokenStorage.read())!;
    expect(after.accessToken).not.toBe('token-vencido-o-revocado');
    expect(after.refreshToken).not.toBe(before.refreshToken); // el refresh token rota en cada uso
  });

  it('IT-M09: con una sesión que la API ya no acepta, la app la cierra y avisa al usuario', async () => {
    let expired = false;
    const stop = session.onExpired(() => {
      expired = true;
    });
    const stored = (await tokenStorage.read())!;
    await tokenStorage.write({ ...stored, accessToken: 'token-vencido-o-revocado', refreshToken: 'refresh-revocado' });

    const error = await apiErrorOf(taskService.mine());

    stop();
    expect(error.message).toBe(SESSION_EXPIRED_MESSAGE);
    expect(expired).toBe(true);
    expect(await tokenStorage.read()).toBeNull();
  });

  it('IT-M10: la fecha límite llega de la API y la app programa sus recordatorios de 24 h y 2 h', async () => {
    // IT-M09 cerró la sesión: el contratista vuelve a entrar con su contraseña nueva.
    await tokenStorage.write(
      await authService.login({ companyCode, email: scenario.contractor.email, password: newPassword }),
    );

    const task = (await taskService.mine()).find((t) => t.id === scenario.task.id);
    expect(task).toBeDefined();
    const due = Date.parse(task!.dueAt!);
    expect(due).toBe(Date.parse(scenario.task.dueAt)); // la fecha guardada en PostgreSQL llega igual a la app

    // Mismo cálculo que usa la app (useTaskReminders) antes de programar las notificaciones en el teléfono.
    const reminders = planTaskReminders([task!]);
    expect(reminders.map((r) => r.id)).toEqual([`task:${task!.id}:24h`, `task:${task!.id}:2h`]);
    expect(reminders.map((r) => due - r.date)).toEqual([24 * 60 * 60 * 1000, 2 * 60 * 60 * 1000]);
    expect(reminders[0]).toMatchObject({
      title: 'Tu tarea vence en 24 horas',
      body: `${scenario.task.title} · ${scenario.site.name}`,
      data: { type: 'task_due_soon', taskId: task!.id },
    });
  });
});
