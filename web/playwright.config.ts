import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de SISTEMA (extremo a extremo) del panel web en un navegador real.
 *
 * - En CI (pull request): compila el panel en modo simulado (VITE_USE_MOCKS=true) y lo sirve con
 *   `vite preview`, así la prueba no depende de la API ni de la base.
 * - Contra un ambiente desplegado: define E2E_BASE_URL (p. ej. https://trazent.vercel.app) y no se
 *   levanta servidor local.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/e2e-junit.xml' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'yarn build && yarn preview --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: { VITE_USE_MOCKS: 'true' },
      },
});
