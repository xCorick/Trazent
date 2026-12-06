// Imprime el SQL que crea la empresa y el administrador de pruebas para las pruebas de
// integración de la web y la móvil (job "apps-integration" de ci.yml). Se usa así:
//   node .github/scripts/seed-integracion-apps.mjs | psql -v ON_ERROR_STOP=1
//
// La contraseña se guarda con el mismo formato que ASP.NET Core Identity (PasswordHasher V3:
// PBKDF2 con HMAC-SHA512 y 100 000 iteraciones), para que la API real la pueda verificar.
// Variables: INTEGRATION_ADMIN_EMAIL, INTEGRATION_ADMIN_PASSWORD.
import { pbkdf2Sync, randomBytes } from 'node:crypto';

const email = process.env.INTEGRATION_ADMIN_EMAIL;
const password = process.env.INTEGRATION_ADMIN_PASSWORD;
if (!email || !password) {
  console.error('Faltan INTEGRATION_ADMIN_EMAIL o INTEGRATION_ADMIN_PASSWORD.');
  process.exit(1);
}

function identityV3Hash(plain) {
  const prf = 2; // KeyDerivationPrf.HMACSHA512
  const iterations = 100_000;
  const salt = randomBytes(16);
  const subkey = pbkdf2Sync(plain, salt, iterations, 32, 'sha512');
  const header = Buffer.alloc(13);
  header.writeUInt8(0x01, 0); // versión del formato (V3)
  header.writeUInt32BE(prf, 1);
  header.writeUInt32BE(iterations, 5);
  header.writeUInt32BE(salt.length, 9);
  return Buffer.concat([header, salt, subkey]).toString('base64');
}

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

console.log(`
WITH c AS (
  INSERT INTO public.companies (name) VALUES ('Empresa de integración (web y móvil)') RETURNING id
)
INSERT INTO public.users
  (company_id, full_name, role, status, user_name, email, password_hash, security_stamp, concurrency_stamp)
SELECT c.id, 'Administrador de integración', 0, 0, ${quote(email)}, ${quote(email)},
       ${quote(identityV3Hash(password))}, gen_random_uuid()::text, gen_random_uuid()::text
  FROM c;
`);
