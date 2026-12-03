import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // PWA: manifiesto + service worker generados al compilar (npm run build).
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        id: '/',
        name: 'Trazent',
        short_name: 'Trazent',
        description: 'Asistencias, tareas y evidencias de contratistas externos.',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#1D4ED8',
        background_color: '#FFFFFF',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La interfaz (HTML, JS, CSS, íconos) queda en caché al instalar: el panel abre sin conexión.
        // Cualquier ruta del panel (/demo/panel/tareas…) carga index.html y React Router decide.
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // Las peticiones a la API (POST /graphql) nunca se guardan en caché: los datos siempre son del
        // servidor, y lo que se crea sin conexión lo maneja la cola de la app (src/features/offline).
        runtimeCaching: [
          {
            // Tipografía Inter: se guarda para que el panel se vea igual sin conexión.
            urlPattern: ({ url }) =>
              url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Fotos de evidencias y asistencias ya vistas (Cloudinary): se pueden volver a ver sin conexión.
            urlPattern: ({ url }) => url.origin === 'https://res.cloudinary.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'cloudinary-photos',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    // Permite importar con "@/..." en lugar de rutas relativas largas.
    alias: { '@': '/src' },
  },
  server: { port: 5173 },
});
