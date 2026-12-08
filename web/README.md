# Trazent · Panel web (PWA)

Panel de administración y supervisión de Trazent, hecho con **React 19 + TypeScript + Vite + Ant Design 5**. Es una
PWA instalable que se conecta a la API GraphQL o, para desarrollar y presentar, a datos simulados.

- **Panel (administrador y supervisor):** inicio con indicadores, asignación de tareas, revisión de evidencias y
  reportes de asistencia (con exportación a CSV).
- **Administración (solo administrador):** alta, edición y desactivación de usuarios, y sitios de trabajo con su
  geocerca (centro y radio).
- **Multiempresa:** cada empresa tiene su propia base de datos (D-21). El panel toma la empresa de la ruta
  (`/<código>/panel`, D-23) y la envía en cada petición con el encabezado `X-Company-Code`.

Los contratistas no usan el panel: registran asistencia y evidencias en la app móvil. Si un contratista intenta entrar
aquí, el panel lo rechaza con un aviso.

## Cómo correrlo

Este proyecto es el workspace `web` del monorepo de Trazent. Las dependencias se instalan **desde la raíz**
(`D:\Trazent`), no desde esta carpeta; el README de la raíz explica la configuración inicial.

```bash
# desde la raíz del monorepo
yarn install
yarn dev:web
```

Abre <http://localhost:5173>, escribe el código de la empresa (en modo simulado, `demo`) y entra.

Comandos de este workspace (desde la raíz, con `yarn workspace trazent-web <comando>`, o desde esta carpeta con
`yarn <comando>`):

| Comando             | Qué hace                                                                      |
| ------------------- | ----------------------------------------------------------------------------- |
| `dev`               | Servidor de desarrollo                                                        |
| `build`             | Revisa los tipos y genera la PWA en `dist/` (con service worker y manifiesto) |
| `preview`           | Sirve la versión compilada para probar la instalación como PWA                |
| `typecheck`         | Solo revisa los tipos de TypeScript                                           |
| `lint` / `lint:fix` | Revisa el código con ESLint / corrige lo que se pueda automáticamente         |

El formato (Prettier), Husky, lint-staged y el CI se configuran en la raíz del monorepo. ESLint
(`eslint.config.js`) sí vive aquí, porque cada proyecto tiene sus propias reglas.

## Rutas

| Pantalla           | Ruta                            | Administrador | Supervisor |
| ------------------ | ------------------------------- | :-----------: | :--------: |
| Elegir empresa     | `/`                             |       ✓       |     ✓      |
| Inicio de sesión   | `/<empresa>/login`              |       ✓       |     ✓      |
| Cambiar contraseña | `/<empresa>/cambiar-contrasena` |       ✓       |     ✓      |
| Inicio             | `/<empresa>/panel`              |       ✓       |     ✓      |
| Tareas             | `/<empresa>/panel/tareas`       |       ✓       |     ✓      |
| Evidencias         | `/<empresa>/panel/evidencias`   |       ✓       |     ✓      |
| Reportes           | `/<empresa>/panel/reportes`     |       ✓       |     ✓      |
| Usuarios           | `/<empresa>/panel/usuarios`     |       ✓       |            |
| Sitios y geocercas | `/<empresa>/panel/sitios`       |       ✓       |            |

## Sesión

- **Una sesión por empresa (D-24).** Si abres la ruta de otra empresa, el panel cierra la sesión actual y pide entrar
  de nuevo.
- **Restaurar al abrir.** Con la API real, al abrir el panel se llama a `auth.refresh` con el refresh token guardado:
  trae tokens nuevos y el usuario actualizado de la base. Si falla, se pide iniciar sesión. Sin red, se conserva la
  sesión guardada.
- **Renovación automática.** El access token se renueva antes de vencer, leyendo su `exp`. Si la API lo rechaza
  (`UNAUTHENTICATED` o `ACCESS_DENIED`), se renueva una vez y se repite la petición; si la renovación falla, se cierra
  la sesión.
- **Contraseña temporal (D-17, D-25).** Si el login trae `mustChangePassword`, el panel solo muestra la pantalla para
  crear una contraseña propia. También se puede cambiar desde el menú del usuario.

Todo esto vive en `src/services` (`session.ts`, `graphql.ts`, `transport.ts`) y `src/context/AuthContext.tsx`.

## Sin conexión (PWA)

- **Interfaz:** el service worker (`vite-plugin-pwa`) guarda HTML, JS, CSS, íconos, tipografía y las fotos ya vistas de
  Cloudinary. El panel abre aunque no haya red.
- **Datos:** la API es `POST /graphql` y esas respuestas no las guarda el service worker. La caché de TanStack Query
  (inicio, tareas, sitios y geocercas, evidencias, usuarios, asistencias del día) se copia a `localStorage` cada vez
  que cambia y se restaura al abrir el panel (`src/features/offline/queryCache.ts`). Sin red se ven los últimos datos
  cargados; al volver la red cada pantalla los actualiza.
- La copia es de una empresa y un usuario, dura hasta 7 días y se borra al cerrar sesión. No incluye reportes.
- **Tareas creadas sin conexión:** van a una cola local y se envían al volver la red (`src/features/offline/outbox.ts`).

## Modo simulado

Con `VITE_USE_MOCKS=true` el panel usa `src/mocks` y no llama a la API. Solo acepta la empresa `demo` y estas cuentas,
todas con la contraseña `demo1234`:

| Rol           | Correo                  |
| ------------- | ----------------------- |
| Administrador | `admin@trazent.mx`      |
| Supervisor    | `supervisor@trazent.mx` |

Los datos viven en memoria: se reinician al recargar la página. Un usuario creado desde _Usuarios_ entra con su
contraseña temporal y el panel le pide cambiarla.

## Conectar a la API real

1. Copia `.env.example` como `.env`.
2. Pon la URL de la API en `VITE_API_URL` (en local, `http://localhost:57930`) y cambia `VITE_USE_MOCKS=false`.
3. Entra por `http://localhost:5173/<código>`, con un código que exista en `Tenants` de la configuración de la API.
4. La API debe permitir el origen del panel en `Cors:AllowedOrigins` (`http://localhost:5173`).

Las consultas GraphQL están en el `api.ts` de cada dominio (`src/features`) y siguen el contrato de
[`docs/api-graphql.md`](../docs/api-graphql.md). Si la API cambia un nombre, solo se ajusta ese archivo.

Enums de `src/types/domain.ts`: todos son texto (`ADMIN`, `IN_PROGRESS`, `APPROVED`…), con los mismos nombres que los
enums de la API (D-29). La base de datos los sigue guardando como número.

## Estructura (diseño atómico)

```
src/
├─ atoms/          Piezas mínimas: Logo, etiquetas de estado, avatar, ícono
├─ molecules/      Combinaciones de átomos: tarjetas, encabezados
├─ components/     Organismos: layout del panel, formularios, tablas, modales
├─ views/          Pantallas completas, una por ruta
│  ├─ auth/        Elegir empresa, inicio de sesión y cambio de contraseña
│  └─ panel/       Panel web
├─ routes/         Rutas, protección por rol y paths por empresa
├─ features/       Datos por dominio: api.ts (llamadas a la API) + hooks.ts (TanStack Query)
│  └─ tasks/ evidences/ attendance/ dashboard/ catalogs/ admin/ reports/ auth/
├─ services/       Compartido: cliente GraphQL, sesión y renovación de tokens, errores, llaves de caché
├─ mocks/          Base de datos y API simulada
├─ context/        Sesión del usuario (AuthContext) y empresa de la ruta (CompanyContext)
├─ types/          Modelos del dominio y DTOs de la API
├─ theme/          Colores y tema de Ant Design
├─ utils/          Formatos, geocerca, código de empresa
└─ styles/         CSS global y responsivo
```

Organización híbrida:

- **Interfaz con diseño atómico:** `views` → `components` → `molecules` → `atoms`. Las pantallas del panel comparten
  la mayoría de sus piezas visuales.
- **Datos por dominio en `src/features`:** cada dominio tiene `api.ts` y `hooks.ts`, y se importa desde su carpeta:
  `import { useTasks } from '@/features/tasks'`.

Las vistas nunca llaman a la API directamente: usan los hooks de `features`, que usan su `api.ts`.

## Pendientes conocidos

- `reports.attendance` todavía no existe en la API: con la API real, _Reportes_ muestra un aviso en lugar de la tabla.
- Quitar las cuentas de demostración (`src/mocks/demoAccounts.ts`) y, al final, la carpeta `src/mocks`.
