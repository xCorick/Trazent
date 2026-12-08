import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de SISTEMA (extremo a extremo) del panel web en un navegador real, con DATOS REALES:
 * el panel se compila apuntando a la API real (VITE_USE_MOCKS=false), que usa PostgreSQL.
 *
 * - Local y en CI: compila el panel contra E2E_API_URL (por defecto http://localhost:5000, la API
 *   levantada con su base de pruebas y los datos de scripts/pruebas/sembrar-datos.mjs) y lo sirve
 *   con `vite preview`.
 * - Contra un ambiente desplegado: define E2E_BASE_URL (p. ej. https://trazent-nu.vercel.app) y no se
 *   levanta servidor local.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: './e2e',
  // Varias pruebas comparten la misma base real: se ejecutan una por una.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/e2e-junit.xml' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'yarn build && yarn preview --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: { VITE_USE_MOCKS: 'false', VITE_API_URL: process.env.E2E_API_URL ?? 'http://localhost:5000' },
      },
});
