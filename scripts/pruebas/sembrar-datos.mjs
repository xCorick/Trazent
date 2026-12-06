// Crea, A TRAVÉS DE LA API REAL, los datos que usan las pruebas de sistema de la web y la móvil:
// un supervisor, dos contratistas (con contraseña definitiva), dos sitios con geocerca, las
// asignaciones y tres tareas. Es lo mismo que haría un administrador desde el panel web.
//
// Requisitos: la API corriendo y el administrador inicial creado
// (.github/scripts/seed-integracion-apps.mjs). Se puede ejecutar varias veces: no duplica datos.
//
//   node scripts/pruebas/sembrar-datos.mjs
//
// Variables (con sus valores por defecto para la base local de pruebas):
//   PRUEBAS_API_URL         http://localhost:5000
//   PRUEBAS_EMPRESA         pruebas
//   PRUEBAS_ADMIN_CORREO    admin.apps@trazent.mx
//   PRUEBAS_ADMIN_CLAVE     Integracion-Apps-2026!
//   PRUEBAS_CLAVE_USUARIOS  Trazent-Pruebas-2026!   (contraseña definitiva de supervisor y contratistas)

const API = (process.env.PRUEBAS_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
const EMPRESA = process.env.PRUEBAS_EMPRESA ?? 'pruebas';
const ADMIN = {
  email: process.env.PRUEBAS_ADMIN_CORREO ?? 'admin.apps@trazent.mx',
  password: process.env.PRUEBAS_ADMIN_CLAVE ?? 'Integracion-Apps-2026!',
};
const CLAVE = process.env.PRUEBAS_CLAVE_USUARIOS ?? 'Trazent-Pruebas-2026!';

export const USUARIOS = [
  { fullName: 'Laura Méndez', email: 'laura.mendez@pruebas.trazent.mx', role: 'SUPERVISOR' },
  { fullName: 'Carlos Ruiz', email: 'carlos.ruiz@pruebas.trazent.mx', role: 'CONTRACTOR', specialty: 'Electricidad' },
  { fullName: 'Ana Torres', email: 'ana.torres@pruebas.trazent.mx', role: 'CONTRACTOR', specialty: 'Limpieza' },
];

const SITIOS = [
  {
    name: 'Obra Centro',
    address: 'Blvd. Hidalgo 120, Hermosillo',
    latitude: 29.0892,
    longitude: -110.9613,
    radiusMeters: 120,
  },
  {
    name: 'Planta Norte',
    address: 'Parque Industrial Norte, Hermosillo',
    latitude: 29.1426,
    longitude: -110.982,
    radiusMeters: 150,
  },
];

const TAREAS = [
  {
    title: 'Revisión de tablero eléctrico, nivel 2',
    sitio: 'Obra Centro',
    contratista: 'carlos.ruiz@pruebas.trazent.mx',
    description: 'Verificar conexiones del breaker principal y etiquetar circuitos.',
  },
  {
    title: 'Cambio de luminarias en estacionamiento',
    sitio: 'Obra Centro',
    contratista: 'carlos.ruiz@pruebas.trazent.mx',
    description: 'Sustituir 6 luminarias fundidas del nivel -1.',
  },
  {
    title: 'Limpieza profunda de recepción',
    sitio: 'Planta Norte',
    contratista: 'ana.torres@pruebas.trazent.mx',
    description: 'Vidrios, mostrador y pisos.',
  },
];

async function gql(query, variables, token) {
  const headers = { 'Content-Type': 'application/json', 'X-Company-Code': EMPRESA };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}/graphql`, { method: 'POST', headers, body: JSON.stringify({ query, variables }) });
  const body = await res.json();
  if (body.errors?.length) {
    const e = body.errors[0];
    throw new Error(`${e.extensions?.code ?? ''} ${e.message}`.trim());
  }
  return body.data;
}

const login = async (email, password) =>
  (
    await gql('mutation($i: LoginInput!){ auth { login(input: $i){ accessToken mustChangePassword } } }', {
      i: { companyCode: EMPRESA, email, password },
    })
  ).auth.login;

async function main() {
  const admin = (await login(ADMIN.email, ADMIN.password)).accessToken;

  // Usuarios: se crean con contraseña temporal y se cambia por la definitiva, como en el primer inicio de sesión.
  const existentes = (await gql('query{ users { list { id email } } }', {}, admin)).users.list;
  const idPorCorreo = new Map(existentes.map((u) => [u.email, u.id]));
  for (const u of USUARIOS) {
    if (idPorCorreo.has(u.email)) continue;
    const creado = (
      await gql(
        'mutation($i: CreateUserInput!){ users { create(input: $i){ temporaryPassword user { id } } } }',
        { i: u },
        admin,
      )
    ).users.create;
    const temporal = await login(u.email, creado.temporaryPassword);
    await gql(
      'mutation($i: ChangePasswordInput!){ auth { changePassword(input: $i) } }',
      { i: { current: creado.temporaryPassword, new: CLAVE } },
      temporal.accessToken,
    );
    idPorCorreo.set(u.email, creado.user.id);
    console.log(`Usuario creado: ${u.fullName} <${u.email}>`);
  }

  // Sitios y asignaciones.
  const sitios = (await gql('query{ sites { list { id name } } }', {}, admin)).sites.list;
  const idPorSitio = new Map(sitios.map((s) => [s.name, s.id]));
  for (const s of SITIOS) {
    if (idPorSitio.has(s.name)) continue;
    const creado = (await gql('mutation($i: CreateSiteInput!){ sites { create(input: $i){ id } } }', { i: s }, admin))
      .sites.create;
    idPorSitio.set(s.name, creado.id);
    console.log(`Sitio creado: ${s.name}`);
  }
  for (const [sitio, correo] of [
    ['Obra Centro', 'carlos.ruiz@pruebas.trazent.mx'],
    ['Planta Norte', 'ana.torres@pruebas.trazent.mx'],
  ]) {
    const siteId = idPorSitio.get(sitio);
    const asignados = (
      await gql('query($s: ID!){ sites { assignments(siteId: $s){ userId } } }', { s: siteId }, admin)
    ).sites.assignments.map((a) => a.userId);
    if (!asignados.includes(idPorCorreo.get(correo))) {
      await gql(
        'mutation($i: SiteAssignmentInput!){ sites { assign(input: $i) } }',
        { i: { siteId, userId: idPorCorreo.get(correo) } },
        admin,
      );
      console.log(`Asignado ${correo} a ${sitio}`);
    }
  }

  // Tareas.
  const tareas = (await gql('query{ tasks { list { title } } }', {}, admin)).tasks.list.map((t) => t.title);
  for (const t of TAREAS) {
    if (tareas.includes(t.title)) continue;
    await gql(
      'mutation($i: CreateTaskInput!){ tasks { create(input: $i){ id } } }',
      {
        i: {
          siteId: idPorSitio.get(t.sitio),
          assignedToId: idPorCorreo.get(t.contratista),
          title: t.title,
          description: t.description,
        },
      },
      admin,
    );
    console.log(`Tarea creada: ${t.title}`);
  }

  console.log(`Datos listos en ${API} (empresa "${EMPRESA}").`);
}

main().catch((error) => {
  console.error(`No se pudieron crear los datos: ${error.message}`);
  process.exit(1);
});
