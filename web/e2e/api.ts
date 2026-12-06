import { ADMIN, EMPRESA } from './datos';

/**
 * Preparación de datos REALES para las pruebas de sistema: llama a la API GraphQL real (la misma que
 * usa el panel), como lo haría un administrador. Así cada prueba trabaja sobre sus propios registros
 * y no depende del orden ni del resultado de las demás.
 */
export const API_URL = (process.env.E2E_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

async function gql<T>(query: string, variables: Record<string, unknown>, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Company-Code': EMPRESA };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}/graphql`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  });
  const body = (await res.json()) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] };
  if (body.errors?.length) {
    const e = body.errors[0];
    throw new Error(`API: ${e.extensions?.code ?? ''} ${e.message}`.trim());
  }
  return body.data as T;
}

let adminToken: string | undefined;

async function admin(): Promise<string> {
  adminToken ??= (
    await gql<{ auth: { login: { accessToken: string } } }>(
      'mutation($i: LoginInput!){ auth { login(input: $i){ accessToken } } }',
      { i: { companyCode: EMPRESA, email: ADMIN.correo, password: ADMIN.clave } },
    )
  ).auth.login.accessToken;
  return adminToken;
}

export async function crearUsuario(datos: {
  fullName: string;
  email: string;
  role: 'SUPERVISOR' | 'CONTRACTOR';
  specialty?: string;
}): Promise<{ id: string; temporaryPassword: string }> {
  const { users } = await gql<{ users: { create: { temporaryPassword: string; user: { id: string } } } }>(
    'mutation($i: CreateUserInput!){ users { create(input: $i){ temporaryPassword user { id } } } }',
    { i: datos },
    await admin(),
  );
  return { id: users.create.user.id, temporaryPassword: users.create.temporaryPassword };
}

export async function crearSitio(name: string): Promise<{ id: string }> {
  const { sites } = await gql<{ sites: { create: { id: string } } }>(
    'mutation($i: CreateSiteInput!){ sites { create(input: $i){ id } } }',
    { i: { name, address: 'Calle de Prueba 1, Hermosillo', latitude: 29.075, longitude: -110.955, radiusMeters: 100 } },
    await admin(),
  );
  return sites.create;
}

async function idDe(
  query: string,
  ruta: (data: never) => { id: string; [k: string]: unknown }[],
  campo: string,
  valor: string,
) {
  const lista = ruta((await gql(query, {}, await admin())) as never);
  const item = lista.find((x) => x[campo] === valor);
  if (!item) throw new Error(`No existe "${valor}" en la base de pruebas: corre scripts/pruebas/sembrar-datos.mjs`);
  return item.id;
}

/** Crea una tarea para un contratista sembrado (por correo) en un sitio sembrado (por nombre). */
export async function crearTarea(title: string, correoContratista: string, sitio: string): Promise<{ id: string }> {
  const assignedToId = await idDe(
    'query{ users { list { id email } } }',
    (d: { users: { list: { id: string; email: string }[] } }) => d.users.list,
    'email',
    correoContratista,
  );
  const siteId = await idDe(
    'query{ sites { list { id name } } }',
    (d: { sites: { list: { id: string; name: string }[] } }) => d.sites.list,
    'name',
    sitio,
  );
  const { tasks } = await gql<{ tasks: { create: { id: string } } }>(
    'mutation($i: CreateTaskInput!){ tasks { create(input: $i){ id } } }',
    { i: { siteId, assignedToId, title, description: 'Creada por las pruebas de sistema.' } },
    await admin(),
  );
  return tasks.create;
}
