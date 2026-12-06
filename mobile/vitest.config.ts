import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';

// Pruebas unitarias de la app móvil: solo lógica pura (geocerca, utilidades, cola sin conexión).
// Los componentes de React Native no se cargan aquí.
// Las de integración (*.integration.test.ts, contra la API real) usan vitest.integration.config.ts.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'src/**/*.integration.test.ts'],
    environment: 'node',
    reporters: ['default', 'junit'],
    outputFile: { junit: 'test-results/unit-junit.xml' },
  },
});
