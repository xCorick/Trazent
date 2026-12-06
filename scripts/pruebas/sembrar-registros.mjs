// Crea ASISTENCIAS y EVIDENCIAS REALES por el mismo camino que la app móvil, para que las pruebas
// de sistema del panel web que las revisan (CP-S11…CP-S14) tengan con qué trabajar:
//   1. El contratista inicia sesión en la API.
//   2. Pide a la API una firma de subida (uploads.createSignature).
//   3. Sube una foto de verdad DIRECTO a Cloudinary con esa firma.
//   4. Registra la asistencia o la evidencia con el public_id; la API verifica la foto en Cloudinary.
//
// Requisitos: la API corriendo CON las variables de Cloudinary (Cloudinary__CloudName, __ApiKey,
// __ApiSecret) y los datos de scripts/pruebas/sembrar-datos.mjs. Si la API no tiene Cloudinary,
// el script lo avisa y termina sin error (las pruebas que dependen de esto quedan como "skipped").
//
//   node scripts/pruebas/sembrar-registros.mjs
//
// Cada ejecución agrega registros nuevos: entradas de hoy (una fuera de la geocerca, que requiere
// revisión) y tres evidencias por revisar (una para aprobar y dos para rechazar o aprobar).

import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const API = (process.env.PRUEBAS_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');
const EMPRESA = process.env.PRUEBAS_EMPRESA ?? 'pruebas';
const CLAVE = process.env.PRUEBAS_CLAVE_USUARIOS ?? 'Trazent-Pruebas-2026!';
// Foto de prueba: una imagen real del repositorio (cualquier JPG o PNG sirve).
const FOTO = process.env.PRUEBAS_FOTO ?? fileURLToPath(new URL('../../mobile/assets/images/icon.png', import.meta.url));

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

const login = async (email) =>
  (
    await gql('mutation($i: LoginInput!){ auth { login(input: $i){ accessToken } } }', {
      i: { companyCode: EMPRESA, email, password: CLAVE },
    })
  ).auth.login.accessToken;

/** Pasos 2 y 3: firma de la API + subida directa a Cloudinary. Devuelve el public_id. */
async function subirFoto(token, kind, clientId, foto) {
  const sig = (
    await gql(
      'mutation($i: UploadSignatureInput!){ uploads { createSignature(input: $i){ cloudName apiKey timestamp signature folder publicId deliveryType } } }',
      { i: { kind, clientId } },
      token,
    )
  ).uploads.createSignature;

  const form = new FormData();
  form.append('file', new Blob([foto]), 'foto.png');
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  form.append('public_id', sig.publicId);
  form.append('type', sig.deliveryType);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`Cloudinary respondió ${res.status}: ${body.error?.message ?? ''}`);
  return body.public_id;
}

async function registrarEntrada(token, foto, sitio, { latitude, longitude }) {
  const clientId = randomUUID();
  const photoKey = await subirFoto(token, 'ATTENDANCE', clientId, foto);
  const a = (
    await gql(
      'mutation($i: RegisterAttendanceInput!){ attendances { register(input: $i){ siteName geofenceStatus requiresReview } } }',
      {
        i: {
          clientId,
          siteId: sitio.id,
          type: 'CHECK_IN',
          capturedAtDevice: new Date().toISOString(),
          latitude,
          longitude,
          accuracyMeters: 8,
          isMocked: false,
          photoKey,
          capturedOffline: false,
        },
      },
      token,
    )
  ).attendances.register;
  console.log(
    `Entrada registrada en ${a.siteName}: ${a.geofenceStatus}${a.requiresReview ? ' (requiere revisión)' : ''}`,
  );
}

async function registrarEvidencia(token, foto, tarea, comment) {
  const clientId = randomUUID();
  const fileKey = await subirFoto(token, 'EVIDENCE', clientId, foto);
  await gql(
    'mutation($i: RegisterEvidenceInput!){ evidences { register(input: $i){ id } } }',
    { i: { clientId, taskId: tarea.id, fileKey, comment, capturedAtDevice: new Date().toISOString() } },
    token,
  );
  console.log(`Evidencia subida para «${tarea.title}»: ${comment}`);
}

async function main() {
  const foto = await readFile(FOTO);
  const carlos = await login('carlos.ruiz@pruebas.trazent.mx');
  const ana = await login('ana.torres@pruebas.trazent.mx');

  // ¿La API tiene Cloudinary? Se pregunta pidiendo una firma (no sube nada).
  try {
    await gql(
      'mutation($i: UploadSignatureInput!){ uploads { createSignature(input: $i){ publicId } } }',
      {
        i: { kind: 'ATTENDANCE', clientId: randomUUID() },
      },
      carlos,
    );
  } catch (error) {
    if (/Cloudinary is not configured/i.test(error.message)) {
      console.log('La API no tiene Cloudinary configurado: no se pueden crear asistencias ni evidencias reales.');
      console.log(
        'Agrega Cloudinary__CloudName, Cloudinary__ApiKey y Cloudinary__ApiSecret a la API y vuelve a correr.',
      );
      return;
    }
    throw error;
  }

  const sitiosDe = async (token) =>
    (await gql('query{ sites { active { id name latitude longitude } } }', {}, token)).sites.active;
  const obraCentro = (await sitiosDe(carlos)).find((s) => s.name === 'Obra Centro');
  const plantaNorte = (await sitiosDe(ana)).find((s) => s.name === 'Planta Norte');

  // Asistencias: Carlos a ~1 km de Obra Centro (fuera de la geocerca → el supervisor la revisa);
  // Ana dentro de Planta Norte. Si ya tienen una entrada abierta, la API lo rechaza y se sigue.
  for (const [token, sitio, punto] of [
    [carlos, obraCentro, { latitude: obraCentro.latitude + 0.009, longitude: obraCentro.longitude }],
    [ana, plantaNorte, { latitude: plantaNorte.latitude, longitude: plantaNorte.longitude }],
  ]) {
    try {
      await registrarEntrada(token, foto, sitio, punto);
    } catch (error) {
      console.log(`No se registró la entrada en ${sitio.name}: ${error.message}`);
    }
  }

  // Evidencias de Carlos en sus tareas, para aprobar y rechazar desde el panel.
  const tareas = (await gql('query{ tasks { mine { id title } } }', {}, carlos)).tasks.mine;
  const luminarias = tareas.find((t) => t.title === 'Cambio de luminarias en estacionamiento');
  const tablero = tareas.find((t) => t.title === 'Revisión de tablero eléctrico, nivel 2');
  await registrarEvidencia(carlos, foto, luminarias, 'Luminarias del pasillo A ya sustituidas.');
  await registrarEvidencia(carlos, foto, luminarias, 'Luminarias del pasillo B, falta una.');
  await registrarEvidencia(carlos, foto, tablero, 'Breaker principal revisado y etiquetado.');

  console.log(`Registros listos en ${API} (empresa "${EMPRESA}").`);
}

main().catch((error) => {
  console.error(`No se pudieron crear los registros: ${error.message}`);
  process.exit(1);
});
