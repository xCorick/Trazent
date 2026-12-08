import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = (path: string) => fileURLToPath(new URL(`./src/${path}`, import.meta.url));

/**
 * Pruebas de INTEGRACIÓN de la app móvil: el código real de la app (servicios, cliente GraphQL,
 * sesión y renovación de tokens) contra la API REAL, que a su vez usa PostgreSQL.
 * Solo se reemplazan los módulos nativos del teléfono que no existen en Node
 * (almacén cifrado y sistema de archivos) por versiones en memoria.
 *
 * Variables (ver src/integration/config.ts):
 *   INTEGRATION_API_URL         URL de la API (por defecto http://localhost:5000)
 *   INTEGRATION_COMPANY         código de empresa (por defecto "pruebas")
 *   INTEGRATION_ADMIN_EMAIL     administrador de la base de pruebas (activa las pruebas con sesión);
 *                               con una API local, por defecto el que crea .github/scripts/seed-integracion-apps.mjs
 *   INTEGRATION_ADMIN_PASSWORD  su contraseña
 */
const apiUrl = process.env.INTEGRATION_API_URL ?? 'http://localhost:5000';
// Con una API local se usa por defecto el administrador de la base de pruebas, para no tener que
// escribir sus credenciales; contra otra API hay que darlas (y permitir escrituras) a propósito.
const isLocalApi = ['localhost', '127.0.0.1'].includes(new URL(apiUrl).hostname);
const localAdmin = isLocalApi
  ? { email: 'admin.apps@trazent.mx', password: 'Integracion-Apps-2026!' }
  : { email: '', password: '' };

export default defineConfig({
  resolve: {
    alias: {
      '@': src(''),
      'expo-secure-store': src('integration/stubs/secureStore.ts'),
      'expo-file-system': src('integration/stubs/fileSystem.ts'),
    },
  },
  test: {
    include: ['src/**/*.integration.test.ts'],
    environment: 'node',
    env: {
      EXPO_PUBLIC_API_URL: apiUrl,
      EXPO_PUBLIC_USE_MOCKS: 'false',
      INTEGRATION_COMPANY: process.env.INTEGRATION_COMPANY ?? 'pruebas',
      INTEGRATION_ADMIN_EMAIL: process.env.INTEGRATION_ADMIN_EMAIL ?? localAdmin.email,
      INTEGRATION_ADMIN_PASSWORD: process.env.INTEGRATION_ADMIN_PASSWORD ?? localAdmin.password,
      INTEGRATION_ALLOW_WRITES: process.env.INTEGRATION_ALLOW_WRITES ?? '',
    },
    // Las pruebas comparten la misma base: se ejecutan en orden, una por una.
    fileParallelism: false,
    sequence: { concurrent: false },
    // La API en Render puede tardar ~1 min en despertar.
    testTimeout: 90_000,
    hookTimeout: 120_000,
    reporters: ['default', 'junit'],
    outputFile: { junit: 'test-results/integration-junit.xml' },
  },
});
