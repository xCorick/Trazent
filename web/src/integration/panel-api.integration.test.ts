import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { siteService, userService } from '@/features/admin/api';
import { authService } from '@/features/auth/api';
import { catalogService } from '@/features/catalogs/api';
import { taskService } from '@/features/tasks/api';
import { ApiError, errorMessage } from '@/services/apiError';
import { session } from '@/services/session';
import { tokenStorage } from '@/services/tokenStorage';
import { Role, TaskStatus } from '@/types';
import type { Site, User } from '@/types';
import { admin, apiUrl, canUseTestDatabase, companyCode, runId } from './config';

/**
 * Pruebas de INTEGRACIÓN del panel web (IT-W01…IT-W09).
 * Cada prueba usa el código real del panel —los mismos servicios que usan las pantallas— contra
 * la API real (.NET + GraphQL), que lee y escribe en PostgreSQL. No hay datos simulados.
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

describe(`Panel web ↔ API sin sesión (${apiUrl})`, () => {
  beforeEach(() => {
    tokenStorage.clear();
    session.setActiveCompany(companyCode);
  });

  it('IT-W01: un login con contraseña incorrecta regresa UNAUTHENTICATED y el mensaje del panel', async () => {
    const error = await apiErrorOf(
      authService.login({ companyCode, email: `nadie.${runId}@trazent.mx`, password: 'contraseña-incorrecta' }),
    );

    expect(error.code).toBe('UNAUTHENTICATED');
    expect(error.status).toBe(401);
    expect(errorMessage(error)).toContain('Correo o contraseña incorrectos');
  });

  it('IT-W02: una empresa que no existe regresa 404 y el panel lo explica en español', async () => {
    const error = await apiErrorOf(
      authService.login({ companyCode: `no-existe-${runId}`, email: 'admin@trazent.mx', password: 'x' }),
    );

    expect(error.status).toBe(404);
    expect(errorMessage(error)).toBe('No existe una empresa con ese código. Revisa la dirección del panel.');
  });

  it('IT-W03: una consulta protegida sin sesión no devuelve datos', async () => {
    const error = await apiErrorOf(catalogService.sites());

    expect(['ACCESS_DENIED', 'UNAUTHENTICATED']).toContain(error.code);
    expect(tokenStorage.read()).toBeNull();
  });
});

describe.runIf(canUseTestDatabase)('Panel web ↔ API ↔ PostgreSQL con sesión de administrador', () => {
  let site: Site;
  let contractor: User;

  beforeAll(async () => {
    tokenStorage.clear();
    const payload = await authService.login({ companyCode, ...admin });
    session.save(companyCode, payload);
  });

  afterAll(() => tokenStorage.clear());

  it('IT-W04: el administrador inicia sesión y la sesión queda guardada con sus tokens', () => {
    const stored = tokenStorage.read();

    expect(stored?.companyCode).toBe(companyCode);
    expect(stored?.user.role).toBe(Role.Admin);
    expect(stored?.mustChangePassword).toBe(false);
    expect(stored?.accessToken.split('.')).toHaveLength(3); // JWT: encabezado.datos.firma
    expect(stored?.refreshToken).toBeTruthy();
  });

  it('IT-W05: crea un sitio y aparece en el catálogo de sitios activos', async () => {
    site = await siteService.create({
      name: `Obra integración ${runId}`,
      address: 'Av. Prueba 123',
      latitude: 31.8679,
      longitude: -116.5965,
      radiusMeters: 150,
    });

    const active = await catalogService.sites();
    const saved = active.find((s) => s.id === site.id);
    expect(saved).toMatchObject({ name: site.name, latitude: 31.8679, longitude: -116.5965, radiusMeters: 150 });
  });

  it('IT-W06: da de alta un contratista con contraseña temporal y lo asigna al sitio', async () => {
    const created = await userService.create({
      fullName: `Contratista integración ${runId}`,
      email: `contratista.${runId}@trazent.mx`,
      role: Role.Contractor,
      specialty: 'Limpieza',
    });
    contractor = created.user;

    expect(created.temporaryPassword.length).toBeGreaterThanOrEqual(8);
    expect((await catalogService.contractors()).map((u) => u.id)).toContain(contractor.id);

    await siteService.assign({ siteId: site.id, userId: contractor.id });
    const assignments = await siteService.assignments(site.id);
    expect(assignments.map((a) => a.userId)).toContain(contractor.id);
  });

  it('IT-W07: crea una tarea para el contratista y se puede consultar con sus datos relacionados', async () => {
    const task = await taskService.create({
      siteId: site.id,
      assignedToId: contractor.id,
      title: `Limpieza área B ${runId}`,
      description: 'Creada por la prueba de integración del panel web.',
    });

    expect(task.status).toBe(TaskStatus.Pending);
    const list = await taskService.list({ assignedToId: contractor.id });
    expect(list.map((t) => t.id)).toContain(task.id);

    const detail = await taskService.get(task.id);
    expect(detail).toMatchObject({ siteName: site.name, assignedToName: contractor.fullName });
  });

  it('IT-W08: si la API rechaza el token, el panel lo renueva solo y repite la consulta', async () => {
    const before = tokenStorage.read()!;
    tokenStorage.write({ ...before, accessToken: 'token-vencido-o-revocado' });

    const sites = await catalogService.sites();

    expect(sites.map((s) => s.id)).toContain(site.id);
    const after = tokenStorage.read()!;
    expect(after.accessToken).not.toBe('token-vencido-o-revocado');
    expect(after.refreshToken).not.toBe(before.refreshToken); // el refresh token rota en cada uso
  });

  it('IT-W09: un refresh token ya usado no sirve y la sesión se cierra', async () => {
    const current = tokenStorage.read()!;
    await session.refresh(); // rota: el refresh token de "current" deja de servir
    let expired = false;
    const stop = session.onExpired(() => {
      expired = true;
    });

    tokenStorage.write({ ...current, accessToken: 'token-vencido-o-revocado' });
    const error = await apiErrorOf(catalogService.sites());

    stop();
    expect(error.code).toBe('UNAUTHENTICATED');
    expect(expired).toBe(true);
    expect(tokenStorage.read()).toBeNull();
  });
});
