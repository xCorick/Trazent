import { postGraphql } from '@/services/transport';
import { admin, companyCode, runId } from './config';

/**
 * Prepara los datos que vería un contratista en la app, como lo haría un administrador desde
 * el panel web: alta del contratista, un sitio asignado y una tarea. Usa la API real.
 */

interface Scenario {
  contractor: { id: string; email: string; fullName: string; temporaryPassword: string };
  site: { id: string; name: string; latitude: number; longitude: number; radiusMeters: number };
  task: { id: string; title: string; dueAt: string };
}

/** Fecha límite de la tarea: dentro de 3 días, así sus dos recordatorios (24 h y 2 h antes) quedan en el futuro. */
const TRES_DIAS_MS = 3 * 24 * 60 * 60 * 1000;

const LOGIN = `mutation($input: LoginInput!) { auth { login(input: $input) { accessToken } } }`;
const CREATE_USER = `mutation($input: CreateUserInput!) {
  users { create(input: $input) { temporaryPassword user { id email fullName } } } }`;
const CREATE_SITE = `mutation($input: CreateSiteInput!) {
  sites { create(input: $input) { id name latitude longitude radiusMeters } } }`;
const ASSIGN_SITE = `mutation($input: SiteAssignmentInput!) { sites { assign(input: $input) } }`;
const CREATE_TASK = `mutation($input: CreateTaskInput!) { tasks { create(input: $input) { id title } } }`;

export async function createScenario(): Promise<Scenario> {
  const login = await postGraphql<{ auth: { login: { accessToken: string } } }>(
    LOGIN,
    { input: { companyCode, ...admin } },
    { companyCode },
  );
  const asAdmin = { companyCode, accessToken: login.auth.login.accessToken };

  const created = await postGraphql<{
    users: { create: { temporaryPassword: string; user: { id: string; email: string; fullName: string } } };
  }>(
    CREATE_USER,
    {
      input: {
        fullName: `Contratista móvil ${runId}`,
        email: `movil.${runId}@trazent.mx`,
        role: 'CONTRACTOR',
        specialty: 'Mantenimiento',
      },
    },
    asAdmin,
  );
  const contractor = { ...created.users.create.user, temporaryPassword: created.users.create.temporaryPassword };

  const site = (
    await postGraphql<{ sites: { create: Scenario['site'] } }>(
      CREATE_SITE,
      { input: { name: `Obra móvil ${runId}`, latitude: 31.8667, longitude: -116.5964, radiusMeters: 120 } },
      asAdmin,
    )
  ).sites.create;

  await postGraphql(ASSIGN_SITE, { input: { siteId: site.id, userId: contractor.id } }, asAdmin);

  const dueAt = new Date(Date.now() + TRES_DIAS_MS).toISOString();
  const createdTask = (
    await postGraphql<{ tasks: { create: { id: string; title: string } } }>(
      CREATE_TASK,
      { input: { siteId: site.id, assignedToId: contractor.id, title: `Revisión de bomba ${runId}`, dueAt } },
      asAdmin,
    )
  ).tasks.create;

  return { contractor, site, task: { ...createdTask, dueAt } };
}
