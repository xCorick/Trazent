# Pruebas, CI/CD y monitoreo de Trazent

Guía para aplicar en el proyecto los tres instrumentos que pide la materia: **pruebas de software** (unitarias,
integración y sistema), **integración y despliegue continuos (CI/CD)** y **monitoreo** (métricas, registros y
trazas). Todo se ejecuta desde **GitHub Actions**.

## 1. Diagnóstico del repositorio (antes de este cambio)

| Aspecto                  | Estado encontrado                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pruebas unitarias        | **No existían.** No hay proyectos `*.Tests` en `Trazent.Api` ni Vitest/Jest en `web` y `mobile`.                                                              |
| Pruebas de integración   | **No existían.** `ci.yml` tenía el comentario «Cuando haya pruebas: dotnet test…».                                                                            |
| Lo que sí hacía `ci.yml` | Prettier, ESLint, verificación de tipos, build de web y API, y aplicar migraciones/funciones en un PostgreSQL vacío (dos veces, para verificar idempotencia). |
| Despliegue               | `db-deploy.yml` aplica migraciones a Neon al fusionar. Web (Vercel) y API (Render) se despliegan por la integración Git de cada plataforma, fuera de Actions. |
| Monitoreo                | **No existía.** Solo los registros de consola de ASP.NET Core.                                                                                                |

La verificación de migraciones del job `db` es una comprobación de base de datos, no una prueba de integración de la
aplicación: no ejercita la API contra la base.

## 2. Qué se agregó

| Archivo                                                        | Para qué                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `Trazent.Api/Trazent.Tests.Unit/`                              | Pruebas **unitarias** de la API (xUnit). Ejemplo: `TenantCatalogTests.cs`.                       |
| `Trazent.Api/Trazent.Tests.Integration/`                       | Pruebas de **integración**: API completa en memoria + PostgreSQL real con las migraciones.       |
| `web/vitest.config.ts`, `web/src/utils/__tests__/*.test.ts`    | Pruebas **unitarias** del panel web (Vitest).                                                    |
| `mobile/vitest.config.ts`, `mobile/src/**/__tests__/*.test.ts` | Pruebas **unitarias** de la app móvil (lógica pura, Vitest).                                     |
| `web/playwright.config.ts`, `web/e2e/*.spec.ts`                | Pruebas de **sistema** (extremo a extremo) del panel en Chromium escritorio y móvil.             |
| `.github/workflows/ci.yml` (modificado)                        | Corre las pruebas en cada pull request y push a `main`.                                          |
| `.github/workflows/cd.yml`                                     | **Despliegue continuo** a Render (API), Vercel (web) y EAS Build (APK) + smoke tests.            |
| `.github/workflows/monitor.yml`                                | Monitoreo sintético cada 30 min; abre un issue si producción no responde.                        |
| `Trazent.Api/Trazent.Api/Observability/`                       | OpenTelemetry (métricas, registros y trazas) y endpoints `/health`, `/health/ready`, `/version`. |

## 3. Preparación local (una sola vez, la hace un integrante)

```bash
git checkout -b feature/pruebas-cicd-monitoreo
# Dependencias de pruebas (actualiza yarn.lock; CI usa --immutable, así que hay que commitearlo)
yarn workspace trazent-web add -D vitest @vitest/coverage-v8 @playwright/test
yarn workspace trazent-mobile add -D vitest
yarn workspace trazent-web exec playwright install chromium

# Comprobar en local
yarn test                                    # unitarias web + móvil
yarn test:e2e                                # sistema (compila el panel en modo simulado)
cd Trazent.Api
dotnet test Trazent.Tests.Unit               # unitarias API
# Integración: necesita PostgreSQL local con db/ aplicado (bash db/scripts/apply-pending.sh)
TEST_DB_CONNECTION="Host=localhost;Username=postgres;Password=postgres;Database=trazent_test" \
  dotnet test Trazent.Tests.Integration
```

Antes del commit, ejecuta `yarn format` (el hook de Husky también lo hace) para que el job `format` no falle.

Los paquetes de OpenTelemetry del `.csproj` usan `1.*` (última versión estable). Para fijar versiones exactas:
`dotnet add Trazent.Api/Trazent.Api.csproj package OpenTelemetry.Extensions.Hosting` (y así con los otros cuatro).

## 4. Pruebas de software

### 4.1 Unitarias (cada integrante)

Prueban una función o clase **aislada**, sin base de datos ni red. Cada integrante agrega su archivo siguiendo los
ejemplos y lo reporta en el documento con la captura del job en Actions.

| Capa  | Herramienta | Dónde va el archivo                               | Ejemplos de candidatos                                                   |
| ----- | ----------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| API   | xUnit       | `Trazent.Api/Trazent.Tests.Unit/<Clase>Tests.cs`  | `TenantCatalog` (hecho), `Result`/`Error`, extensiones funcionales       |
| Web   | Vitest      | `web/src/<carpeta>/__tests__/<modulo>.test.ts`    | `geo`, `companyCode`, `validation` (hechos), `format`, `csv`             |
| Móvil | Vitest      | `mobile/src/<carpeta>/__tests__/<modulo>.test.ts` | `previewGeofence` (hecho), `utils/format`, `utils/geo`, `offline/outbox` |

Convención de nombres: `Metodo_Condicion_ResultadoEsperado` en C# y frases en español en `it(...)`.

### 4.2 Integración (automática en CI)

`Trazent.Tests.Integration` levanta la API real con `WebApplicationFactory<Program>` y la conecta a un PostgreSQL
real (contenedor `postgres:17` del job `api-integration`) donde primero se aplican **todas** las migraciones y
funciones de `db/`. Se crea un administrador de prueba y se verifica:

| Caso                                                | Capas que integra                                       |
| --------------------------------------------------- | ------------------------------------------------------- |
| Sin `X-Company-Code` → 400 `BAD_USER_INPUT`         | Middleware de empresa                                   |
| Empresa inexistente → 404 `NOT_FOUND`               | Middleware + catálogo de empresas                       |
| Login con contraseña incorrecta → `UNAUTHENTICATED` | GraphQL → servicio → repositorio → `get_user_for_login` |
| Login correcto → token → `companies.mine` con datos | Todo lo anterior + JWT + autorización por rol + base    |
| Operación protegida sin token → error               | Autorización                                            |
| `/health` y `/health/ready`                         | Health checks + conexión a la base                      |

### 4.3 Sistema (automática en CI y después de cada despliegue)

Playwright abre el panel compilado en un navegador real (Chromium de escritorio y emulación de Pixel 7):

| ID     | Caso                                                       |
| ------ | ---------------------------------------------------------- |
| CP-S01 | Ruta protegida sin sesión redirige a inicio de sesión      |
| CP-S02 | Administrador inicia sesión y llega al panel               |
| CP-S03 | Credenciales incorrectas muestran mensaje de error         |
| CP-S04 | Supervisor abre la sección de tareas                       |
| CP-S05 | Supervisor no puede entrar a usuarios (solo administrador) |
| CP-S06 | La PWA publica su manifiesto                               |

En pull requests corren contra el panel en **modo simulado** (`VITE_USE_MOCKS=true`), por lo que no dependen de que
la API esté terminada. Después de desplegar, `cd.yml` corre CP-S01 y CP-S06 contra producción y además prueba la API
publicada con `curl` (salud, base de datos y respuesta `UNAUTHENTICATED` a un login inválido).

El reporte HTML de Playwright (con capturas, video y traza de los fallos) se descarga desde la ejecución en
**Actions → artefacto `playwright-report`**.

## 5. CI/CD con GitHub Actions

```
PR a main ──► CI: formato · lint · tipos · unitarias · integración (API+PostgreSQL) · sistema (Playwright) · migraciones
                 │ (protección de main exige el check "ci")
merge a main ─► CI en main ──► CD: deploy-api (Render) · deploy-web (Vercel) · deploy-mobile (EAS APK)
                                     └─► smoke: pruebas de sistema contra producción
            └─► db-deploy.yml: migraciones a Neon (ya existía)
```

Como el proyecto todavía no está terminado, esto funciona igual mientras se sigan subiendo cambios: cada merge a
`main` se despliega solo si pasó CI, y solo se publica la parte que cambió.

### Configuración (una vez)

1. **Render (API):** servicio → Settings → **Auto-Deploy: Off** (para que solo despliegue Actions) y copiar el
   **Deploy Hook**. En _Health Check Path_ poner `/health`. En **Environment** agregar
   `Cors__AllowedOrigins__0=<URL pública de Vercel>` (sin "/" final); sin esto el navegador bloquea las llamadas del
   panel a la API.
2. **Vercel (web):** en `web/`, `npx vercel link`; copiar `orgId` y `projectId` de `web/.vercel/project.json`. Crear
   un token en vercel.com/account/tokens. En el proyecto → Settings → **Environment Variables** (Production):
   `VITE_API_URL=https://trazent.onrender.com` y `VITE_USE_MOCKS=false`. En **Deployment Protection**, dejar pública
   la URL de producción (si no, muestra «Login – Vercel» y las pruebas de sistema no pueden entrar).
   `web/vercel.json` desactiva el despliegue automático de `main` por Git (las vistas previas de PR siguen).
3. **Expo (móvil):** en `mobile/`, `npx eas-cli@latest init` (agrega `extra.eas.projectId` a `app.json`; commitearlo)
   y crear un token en expo.dev → Access tokens. El perfil `preview` de `eas.json` ya apunta a la API de producción.
4. **GitHub → Settings → Secrets and variables → Actions:**
   - Secrets: `RENDER_DEPLOY_HOOK_URL`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `EXPO_TOKEN`.
   - Variables: `API_URL`, `WEB_URL`, `SMOKE_COMPANY_CODE`, y al final `CD_ENABLED=true` (enciende `cd.yml`).
5. **GitHub → Settings → Environments → production:** opcionalmente agregar _Required reviewers_ para aprobar cada
   despliegue (eso convierte el flujo en **entrega** continua en lugar de **despliegue** continuo).
6. **Primera prueba:** Actions → **CD** → _Run workflow_ con `force_all` marcado (despliega API, web y APK aunque no
   hayan cambiado y corre las pruebas de sistema contra producción).

## 6. Monitoreo (métricas, registros y trazas)

Herramienta: **OpenTelemetry** en la API, exportando por OTLP a **Grafana Cloud** (plan gratuito), que guarda
métricas (Prometheus/Mimir), registros (Loki) y trazas (Tempo) y las muestra en Grafana.

| Pilar     | Qué se recolecta                                                                                            | Dónde se ve en Grafana                                      |
| --------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Métricas  | Duración y código de cada petición HTTP, conexiones de Kestrel, GC/hilos de .NET, pool y comandos de Npgsql | Explore → Metrics (`http_server_request_duration_seconds…`) |
| Registros | Todos los `ILogger` de la API, estructurados y con `trace_id`                                               | Explore → Logs (`service_name="trazent-api"`)               |
| Trazas    | Cada `POST /graphql` con sus consultas a PostgreSQL y llamadas HTTP (Cloudinary, Expo Push)                 | Explore → Traces / Application Observability                |

Pasos:

1. Crear cuenta en grafana.com → crear stack → tarjeta **OpenTelemetry → Configure** → generar token.
2. Copiar las variables que muestra y agregarlas en **Render → Environment** del servicio de la API:
   `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf`, `OTEL_EXPORTER_OTLP_ENDPOINT=…`, `OTEL_EXPORTER_OTLP_HEADERS=…`.
3. Desplegar. Si `OTEL_EXPORTER_OTLP_ENDPOINT` no existe (local, CI, pruebas), la API no exporta nada.
4. Usar la app unos minutos y revisar en Grafana: un tablero con tasa de peticiones, errores y latencia (p95), una
   búsqueda de logs con error y una traza de `auth.login` mostrando la consulta `get_user_for_login`.
5. Opcional: crear una **alerta** en Grafana (p. ej. latencia p95 > 2 s o errores 5xx > 0 en 5 min).

El tablero **«Trazent – Monitoreo de la API»** está versionado como código en
[`docs/monitoreo/grafana-dashboard-trazent.json`](monitoreo/grafana-dashboard-trazent.json): no contiene datos, solo
las consultas (PromQL, LogQL y TraceQL) que Grafana ejecuta cada 30 s. Para recrearlo: Grafana → Dashboards → New →
**Import** → pegar el JSON.

Además, `monitor.yml` hace **monitoreo sintético** cada 30 minutos (`/health`, `/health/ready` y el panel web), deja
una tabla de tiempos en el resumen de la ejecución y abre un issue «Incidente» si algo falla. Se enciende con la
variable de repositorio `API_URL`; el panel web solo se revisa cuando además existe `WEB_URL`.

## 7. Evidencias sugeridas para el documento

| Sección     | Captura                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| Unitarias   | Job `api`, `web` y `mobile` en verde con el conteo de pruebas; código de la prueba de cada integrante.     |
| Integración | Job `api-integration` (aplicación de migraciones + `dotnet test` con los 7 casos).                         |
| Sistema     | Job `e2e-web` y el reporte HTML de Playwright; job `smoke` de `cd.yml`.                                    |
| CI/CD       | Pestaña Actions con CI → CD encadenados; secretos configurados (sin valores); deploy en Render/Vercel/EAS. |
| Monitoreo   | Grafana: métricas, logs y una traza; resumen del workflow `Monitor`; un issue de incidente de prueba.      |

## 8. Fuentes

- ISTQB, _Standard Glossary of Terms used in Software Testing_ (niveles de prueba).
- Microsoft Learn, _Integration tests in ASP.NET Core_.
- Playwright, _Continuous Integration_.
- Render, _Deploy Hooks_. Vercel, _How can I use GitHub Actions with Vercel?_. Expo, _expo-github-action_.
- Microsoft Learn, _.NET observability with OpenTelemetry_; OpenTelemetry, _.NET Getting Started_.
- Grafana Labs, _Send data to the Grafana Cloud OTLP endpoint_.
