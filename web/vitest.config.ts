import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Pruebas unitarias del panel web (lógica pura: utils, validaciones, servicios).
// Las pruebas de sistema (navegador real) están en e2e/ y las corre Playwright.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    reporters: ['default', 'junit'],
    outputFile: { junit: 'test-results/unit-junit.xml' },
    coverage: { provider: 'v8', include: ['src/utils/**'], reporter: ['text', 'html'] },
  },
});
