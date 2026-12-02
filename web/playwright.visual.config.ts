import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Pruebas de SISTEMA en modo visual: abre Chrome en pantalla y ejecuta los casos
 * uno por uno, despacio, grabando video de cada uno.
 * GitHub Actions NO usa este archivo; usa playwright.config.ts (rápido e invisible).
 */
export default defineConfig({
  ...base,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['html', { open: 'always' }]],
  use: {
    ...base.use,
    headless: false,
    launchOptions: { slowMo: 800 },
    video: 'on',
    screenshot: 'on',
  },
});
