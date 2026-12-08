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
| `web/playwright.config.ts`, `web/e2e/*.spec.ts`                | Pruebas de **sistema** (extremo a extremo) del panel en Chromium de escritorio.                  |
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
yarn test:e2e                                # sistema (necesita la API local, ver 4.3.1)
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

#### 4.2.1 Integración del panel web y de la app móvil (job `apps-integration`)

Prueban que el **código real de cada app** (los mismos servicios que usan las pantallas: cliente GraphQL, sesión,
renovación de tokens, conversión de datos) funciona contra la **API real**, que a su vez usa **PostgreSQL**. No hay
datos simulados ni `fetch` falso. En CI el job levanta un `postgres:17`, aplica las migraciones, crea un administrador
de prueba (`.github/scripts/seed-integracion-apps.mjs`), arranca la API con `dotnet run` y corre las dos suites.

| ID     | App   | Caso                                                                              |
| ------ | ----- | --------------------------------------------------------------------------------- |
| IT-W01 | Web   | Login con contraseña incorrecta → `UNAUTHENTICATED` y mensaje del panel           |
| IT-W02 | Web   | Empresa inexistente → 404 y mensaje en español                                    |
| IT-W03 | Web   | Consulta protegida sin sesión → no devuelve datos                                 |
| IT-W04 | Web   | Administrador inicia sesión; la sesión se guarda con JWT y refresh token          |
| IT-W05 | Web   | Crea un sitio y aparece en el catálogo de sitios activos                          |
| IT-W06 | Web   | Da de alta un contratista (contraseña temporal) y lo asigna al sitio              |
| IT-W07 | Web   | Crea una tarea y se consulta con el nombre del sitio y del contratista            |
| IT-W08 | Web   | Token rechazado → el panel lo renueva solo y repite la consulta                   |
| IT-W09 | Web   | Refresh token ya usado → la sesión se cierra                                      |
| IT-M01 | Móvil | Login con contraseña incorrecta → «Correo o contraseña incorrectos.»              |
| IT-M02 | Móvil | Código de empresa inexistente → mensaje para revisar el código                    |
| IT-M03 | Móvil | Consulta protegida sin sesión → no devuelve datos                                 |
| IT-M04 | Móvil | Contratista entra con contraseña temporal; la app convierte rol y estado a número |
| IT-M05 | Móvil | Cambia la contraseña temporal (falla esperada: error conocido de renovación)      |
| IT-M06 | Móvil | Ve el sitio asignado con sus coordenadas de geocerca                              |
| IT-M07 | Móvil | Ve su tarea; el estado `PENDING` se convierte a `TaskStatus.Pending`              |
| IT-M08 | Móvil | Token rechazado → la app lo renueva sola y repite la consulta                     |
| IT-M09 | Móvil | Sesión que la API ya no acepta → la app la cierra y muestra «Tu sesión expiró…»   |
| IT-M10 | Móvil | La fecha límite llega de la API y la app calcula sus recordatorios de 24 h y 2 h  |

Las pruebas IT-W04…09 e IT-M04…10 **crean registros**, por eso solo corren contra una base de pruebas (API en
`localhost`). Contra producción solo corren las tres de cada app que no inician sesión.

```powershell
# En tu computadora, contra la API publicada (solo IT-W01…03 e IT-M01…03; las demás salen "skipped")
$env:INTEGRATION_API_URL = "https://trazent.onrender.com"; $env:INTEGRATION_COMPANY = "demo"
yarn workspace trazent-web test:integration
yarn workspace trazent-mobile test:integration

# Las 19 de integración (9 web + 10 móvil): con PostgreSQL local + la API corriendo en http://localhost:5000 (en una terminal nueva).
# Con una API local, la configuración usa sola el administrador de prueba (admin.apps@trazent.mx);
# INTEGRATION_ADMIN_EMAIL / INTEGRATION_ADMIN_PASSWORD solo hacen falta para otra base (en CI se pasan así).
yarn workspace trazent-web test:integration
yarn workspace trazent-mobile test:integration
```

Los resultados JUnit quedan en `web/test-results/integration-junit.xml` y `mobile/test-results/integration-junit.xml`
(en CI: artefacto `apps-integration-results`).

### 4.3 Sistema (automática en CI y después de cada despliegue)

Playwright abre el panel compilado en un navegador real (Chromium de escritorio):

| ID     | Caso                                                       |
| ------ | ---------------------------------------------------------- |
| CP-S01 | Ruta protegida sin sesión redirige a inicio de sesión      |
| CP-S02 | Administrador inicia sesión y llega al panel               |
| CP-S03 | Credenciales incorrectas muestran mensaje de error         |
| CP-S04 | Supervisor abre la sección de tareas                       |
| CP-S05 | Supervisor no puede entrar a usuarios (solo administrador) |
| CP-S06 | La PWA publica su manifiesto                               |
| CP-S07 | Desde la raíz se elige la empresa y se llega a su login    |
| CP-S08 | El dashboard muestra los indicadores del día               |
| CP-S09 | El supervisor asigna una tarea y aparece en la lista       |
| CP-S10 | Las tareas se filtran por estado                           |
| CP-S11 | Rechazar evidencia exige comentario                        |
| CP-S12 | Aprobar evidencia la quita de «Por revisar»                |
| CP-S13 | Revisar y aceptar una asistencia fuera de geocerca         |
| CP-S14 | Exportar el reporte de asistencias como CSV                |
| CP-S15 | Alta de contratista con contraseña temporal                |
| CP-S16 | Crear un sitio con su geocerca                             |
| CP-S17 | Cerrar sesión regresa al login y protege el panel          |
| CP-S18 | Una dirección inexistente muestra «no encontrado»          |

Casos de administración (`web/e2e/administracion.spec.ts`). Crean sus propios datos a través de la API
(`web/e2e/api.ts`: `crearUsuario`, `crearSitio`, `crearTarea`) y luego los manejan desde el panel:

| ID     | Caso                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------- |
| CP-S19 | El administrador edita los datos de un contratista                                                |
| CP-S20 | Un usuario desactivado no puede iniciar sesión hasta que lo reactivan                             |
| CP-S21 | El administrador edita la dirección de un sitio                                                   |
| CP-S22 | Asignar un contratista a un sitio y después quitarlo                                              |
| CP-S23 | Un sitio desactivado pasa a «Inactivos» y se puede volver a activar                               |
| CP-S24 | El supervisor cancela una tarea y la vuelve a abrir                                               |
| CP-S25 | El buscador de usuarios filtra por nombre o correo                                                |
| CP-S26 | Primer inicio de sesión: el supervisor crea su contraseña y entra (**falla esperada**, ver abajo) |

**Resultado con datos reales: 26 casos → 22 pasan, 4 omitidos (CP-S11…S14).** CP-S26 está marcada con
`test.fail`: documenta un error real de la app encontrado por la prueba (`change_user_password` revoca los refresh
tokens y después el panel intenta renovar la sesión con el token revocado → «Tu sesión expiró»; la contraseña sí
cambia en la base). Es la misma causa que IT-M05. Al corregirse el error, la prueba avisará y se quita el `test.fail`.

Todas corren con **datos reales**: el panel habla con la API real (.NET) y esta con PostgreSQL; no se usa el modo
simulado. En pull requests, el job `e2e-web` levanta un PostgreSQL propio, aplica `db/`, crea el administrador de
prueba, arranca la API, siembra los datos con `scripts/pruebas/sembrar-datos.mjs` y luego corre Playwright. Lo que
crea cada prueba lleva un sufijo único, así que se pueden repetir sin limpiar la base.

CP-S11, CP-S12, CP-S13 y CP-S14 necesitan asistencias o evidencias, que solo se crean desde la app móvil con foto
(la API las sube a Cloudinary). Si todavía no hay, Playwright las marca como **skipped** con el motivo. Con las
variables de Cloudinary en la API, `node scripts/pruebas/sembrar-registros.mjs` sube una foto real y crea asistencias
(una dentro y otra fuera de geocerca) y evidencias para que esos cuatro casos también corran; sin Cloudinary el
script avisa y termina sin error.

Después de desplegar, `cd.yml` corre CP-S01 y CP-S06 (no inician sesión) contra producción y además prueba la API
publicada con `curl` (salud, base de datos y respuesta `UNAUTHENTICATED` a un login inválido).

#### 4.3.1 Ambiente local con datos reales (lo usan la web y la móvil)

Requisitos: PostgreSQL 17 (usuario `postgres`), .NET 10, Node 22 y Yarn 4. Desde la raíz del repositorio, en PowerShell:

```powershell
# 1. Base de datos de pruebas con el esquema (una vez)
$env:PGHOST = "localhost"; $env:PGUSER = "postgres"; $env:PGPASSWORD = "postgres"
createdb trazent_local
$env:PGDATABASE = "trazent_local"; bash db/scripts/apply-pending.sh

# 2. Empresa "pruebas" y su administrador (una vez)
node .github/scripts/seed-integracion-apps.mjs | psql -v ON_ERROR_STOP=1

# 3. API real en http://localhost:5000 (dejar esta ventana abierta)
$env:ASPNETCORE_ENVIRONMENT = "Pruebas"; $env:ASPNETCORE_URLS = "http://localhost:5000"
$env:Auth__SigningKey = "clave-local-de-pruebas-de-sistema-trazent-32-bytes-min"
$env:Tenants__pruebas__ConnectionString = "Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=trazent_local"
dotnet run --project Trazent.Api/Trazent.Api/Trazent.Api.csproj --no-launch-profile

# 4. En otra ventana: supervisor, contratistas, sitios, asignaciones y tareas, creados a través de la API
node scripts/pruebas/sembrar-datos.mjs
```

`ASPNETCORE_ENVIRONMENT=Pruebas` evita que la API cargue el `appsettings.Development.json` personal de cada
integrante. Para que las fotos de asistencia y evidencias funcionen, la API también necesita las variables de
Cloudinary (`Cloudinary__CloudName`, `Cloudinary__ApiKey`, `Cloudinary__ApiSecret`), que **no se suben al repositorio**.

Cuentas que quedan (empresa `pruebas`): administrador `admin.apps@trazent.mx`, supervisora `laura.mendez@pruebas.trazent.mx`
y contratistas `carlos.ruiz@pruebas.trazent.mx` y `ana.torres@pruebas.trazent.mx` (contraseña en `sembrar-datos.mjs`).

**Ejecutar las pruebas de sistema de la web** (con la API del paso 3 encendida):

```powershell
yarn workspace trazent-web exec playwright install chromium   # una vez
yarn workspace trazent-web test:e2e                           # los 26 casos, en Chromium de escritorio
yarn workspace trazent-web exec playwright test --ui          # modo UI (visual)
yarn workspace trazent-web exec playwright test --headed --project=chromium   # viendo el navegador
yarn workspace trazent-web exec playwright show-report        # reporte HTML con capturas
```

El reporte HTML de Playwright (con capturas, video y traza de los fallos) se descarga desde la ejecución en
**Actions → artefacto `playwright-report`**.

### 4.4 Sistema de la app móvil (Maestro, en MEmu, emulador o celular Android)

[Maestro](https://maestro.dev) abre la app instalada en Android y la usa como una persona: toca, escribe y revisa lo
que aparece en pantalla. Los flujos están en `mobile/.maestro/` (uno por caso) y guardan capturas en cada paso clave.
Igual que el panel, usan **datos reales**: el APK de pruebas habla con la API local de la sección 4.3.1
(`http://127.0.0.1:5000`, que llega a la PC con `adb reverse`), sin modo simulado.

| ID     | Caso                                                                  |
| ------ | --------------------------------------------------------------------- |
| CP-M01 | Sin sesión, la app abre en el inicio de sesión                        |
| CP-M02 | Credenciales incorrectas muestran el error                            |
| CP-M03 | El formulario valida campos vacíos y el formato del código de empresa |
| CP-M04 | Un supervisor no puede usar la app (solo contratistas)                |
| CP-M05 | El contratista inicia sesión y ve sus pestañas                        |
| CP-M06 | Mis tareas: por hacer y terminadas                                    |
| CP-M07 | Detalle de una tarea con la sección para subir evidencia              |
| CP-M08 | Vista previa de la geocerca: dentro y fuera                           |
| CP-M09 | Registrar entrada con foto (cámara del emulador) y ubicación          |
| CP-M10 | Modo sin conexión: la app lo indica y ofrece guardar en el teléfono   |
| CP-M11 | Cerrar sesión con confirmación                                        |

No corren en GitHub Actions: un emulador de Android ahí es lento e inestable. Se ejecutan en la computadora de un
integrante y la evidencia son las capturas de `mobile/test-results/maestro/` y la grabación de pantalla.
Dos casos tienen requisitos que MEmu no cumple, y por eso se excluyen ahí con `test:e2e:memu`:

- **CP-M09** (etiqueta `camara`): necesita una app de cámara en el Android (MEmu no trae ninguna) y las variables de
  Cloudinary en la API (la foto se sube ahí).
- **CP-M10** (etiqueta `sin-red`): activa el modo avión real. En MEmu, adb se conecta por la red del Android, así
  que el modo avión también desconecta a Maestro. Corre en un emulador de Android Studio o en un celular por USB.

Resultado en MEmu con datos reales: **9 de 9 pasan** (CP-M01…M08 y CP-M11).

**Preparación (una vez, en Windows):**

1. Java 17 (Eclipse Temurin) y un Android: MEmu (Android 9, 64 bits), un emulador de Android Studio o un celular con
   depuración USB.
2. SDK de Android sin Android Studio, en `C:\Android\Sdk`: descargar las _command line tools_ de Google, aceptar las
   licencias con `sdkmanager --licenses` e instalar
   `platform-tools`, `platforms;android-37.0`, `build-tools;37.0.0`, `ndk;27.1.12297006`, `cmake;3.22.1` y
   `cmake;3.31.6`.
3. Activar las rutas largas de Windows (PowerShell **como administrador**; el código nativo de reanimated y
   gesture-handler genera rutas de más de 260 caracteres):

   ```powershell
   New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force
   ```

4. Maestro: descargar `maestro.zip` de la página de versiones de Maestro en GitHub, descomprimirlo en `C:\maestro` y
   agregar `C:\maestro\maestro\bin` al `PATH`.
5. Conectar el Android (MEmu escucha en `127.0.0.1:21503` y trae su propio `adb.exe`):

   ```powershell
   adb connect 127.0.0.1:21503
   adb devices
   ```

**Compilar e instalar el APK de pruebas.** Para que las rutas no rebasen el límite, se compila en una **copia** del
repositorio en una carpeta corta (`C:\tz`); `expo prebuild` modifica `package.json` y genera `android/`, y así eso
queda solo en la copia:

```powershell
robocopy . C:\tz /MIR /XD node_modules .git android .cxx test-results playwright-report bin obj .claude
cd C:\tz; yarn install; cd mobile
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"; $env:ANDROID_HOME = "C:\Android\Sdk"
$env:EXPO_PUBLIC_USE_MOCKS = "false"; $env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:5000"; $env:NODE_ENV = "production"
yarn expo prebuild --platform android --no-install --clean
# Solo en este APK de pruebas: permitir http hacia la API local (agregar
# android:usesCleartextTraffic="true" a <application> en android/app/src/main/AndroidManifest.xml)
Set-Content android/local.properties "sdk.dir=C\:\\Android\\Sdk`ncmake.dir=C\:\\Android\\Sdk\\cmake\\3.31.6"
cd android; .\gradlew.bat assembleRelease -PreactNativeArchitectures=x86_64; cd ..
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:5000 tcp:5000
```

`cmake.dir` apunta a CMake 3.31.6 porque su `ninja` sí maneja rutas largas (el de 3.22.1 no). La primera compilación
tarda varios minutos. Al instalar, MEmu puede preguntar por Google Play Protect: elegir **No enviar**.
`adb reverse` se pierde al reiniciar MEmu o adb; `test:e2e:memu` lo vuelve a crear antes de correr (necesita el `adb.exe` de MEmu en el `PATH`). Si la app no llega a la API, todos los casos con inicio de sesión fallan.

El APK lleva el código JavaScript adentro, así que no necesita Metro ni Expo Go. Expo Go no sirve para estas
pruebas: desde el SDK 53 no trae notificaciones push y la app se cierra al iniciar sesión.

**Ejecutar** (con la API de la sección 4.3.1 encendida y MEmu abierto, para ver las pruebas en pantalla):

```powershell
yarn workspace trazent-mobile test:e2e:memu                               # en MEmu: los 9 que aplican (sin camara ni sin-red)
yarn workspace trazent-mobile test:e2e                                    # los 11 (emulador de Android Studio o celular)
cd mobile; maestro test .maestro/CP-M08_geocerca.yaml                     # un solo caso
cd mobile; maestro studio                                                 # ventana para ver la pantalla y armar pasos
```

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

| Sección     | Captura                                                                                                     |
| ----------- | ----------------------------------------------------------------------------------------------------------- |
| Unitarias   | Job `api`, `web` y `mobile` en verde con el conteo de pruebas; código de la prueba de cada integrante.      |
| Integración | Job `api-integration` (aplicación de migraciones + `dotnet test` con los 7 casos).                          |
| Integración | Job `apps-integration`: web (IT-W01…09) y móvil (IT-M01…10) contra la API real + PostgreSQL.                |
| Sistema     | Job `e2e-web` y el reporte HTML de Playwright; job `smoke` de `cd.yml`.                                     |
| Sistema     | Web local en modo visual: `playwright test --ui` / `--headed` y `show-report` (22 pasan, 4 omitidos).       |
| Sistema     | Móvil en MEmu: `test:e2e:memu` (9/9), capturas de `mobile/test-results/maestro/` y video.                   |
| Sistema     | Datos reales en la base: `docs/evidencias/datos-reales-en-base.md` + capturas de Database Client (VS Code). |
| CI/CD       | Pestaña Actions con CI → CD encadenados; secretos configurados (sin valores); deploy en Render/Vercel/EAS.  |
| CI/CD       | Página de descarga del APK en expo.dev (Succeeded + Install).                                               |
| Monitoreo   | Ya tomadas: `docs/evidencias/capturas/monitoreo/` (explicadas en `docs/evidencias/monitoreo-grafana.md`).   |
| Monitoreo   | Resumen de una ejecución del workflow `Monitor` (tabla de tiempos).                                         |

Requisitos para ejecutar cada tipo de prueba con éxito: `docs/evidencias/requisitos-ejecucion-pruebas.md`.

## 8. Fuentes

- ISTQB, _Standard Glossary of Terms used in Software Testing_ (niveles de prueba).
- Microsoft Learn, _Integration tests in ASP.NET Core_.
- Playwright, _Continuous Integration_.
- Render, _Deploy Hooks_. Vercel, _How can I use GitHub Actions with Vercel?_. Expo, _expo-github-action_.
- Microsoft Learn, _.NET observability with OpenTelemetry_; OpenTelemetry, _.NET Getting Started_.
- Grafana Labs, _Send data to the Grafana Cloud OTLP endpoint_.
