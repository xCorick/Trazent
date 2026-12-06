# Qué se configura y qué se hace para ejecutar cada tipo de prueba (web y móvil)

Material para el documento. Resume, por tipo de prueba y por aplicación, lo que hay que tener instalado, lo que
hay que preparar y el comando que la ejecuta con éxito. Todas las pruebas usan **datos reales**: la API .NET real y
PostgreSQL, sin modo simulado. Comandos en PowerShell, desde la raíz del repositorio.

## 1. Resumen

| Tipo        | App   | Herramienta | ¿Necesita la API local? | ¿Corre en GitHub Actions?           | Resultado actual                                                   |
| ----------- | ----- | ----------- | ----------------------- | ----------------------------------- | ------------------------------------------------------------------ |
| Unitarias   | Web   | Vitest      | No                      | Sí (job `web`)                      | Pasan                                                              |
| Unitarias   | Móvil | Vitest      | No                      | Sí (job `mobile`)                   | Pasan                                                              |
| Integración | Web   | Vitest      | Sí                      | Sí (job `apps-integration`)         | 9/9                                                                |
| Integración | Móvil | Vitest      | Sí                      | Sí (job `apps-integration`)         | 10/10 (IT-M05 = falla esperada)                                    |
| Sistema     | Web   | Playwright  | Sí + datos sembrados    | Sí (job `e2e-web` y `smoke` del CD) | 26 casos: 22 pasan, 4 omitidos (Cloudinary), CP-S26 falla esperada |
| Sistema     | Móvil | Maestro     | Sí + datos sembrados    | **No** (se corre en una PC)         | 11 casos: 9 pasan en MEmu, 2 no aplican en MEmu                    |

## 2. Requisitos comunes (una sola vez)

| Qué                  | Para qué                                  | Cómo                                                           |
| -------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| Node 22 + Yarn 4     | Ejecutar Vitest, Playwright y los scripts | Instalar Node 22; `corepack enable`; `yarn install` en la raíz |
| Git + el repositorio | Código y pruebas                          | `git clone` y rama al día con `main`                           |

Con solo esto ya corren las **pruebas unitarias** de las dos apps.

## 3. Ambiente local con datos reales (integración y sistema)

Requisitos: **PostgreSQL 17** (usuario `postgres`, contraseña `postgres`), **.NET 10 SDK** y **Git Bash** (para
`apply-pending.sh`).

**Una sola vez:**

```powershell
# 1. Base de pruebas con todas las migraciones y funciones de db/
$env:PGHOST = "localhost"; $env:PGUSER = "postgres"; $env:PGPASSWORD = "postgres"
createdb trazent_local
$env:PGDATABASE = "trazent_local"; bash db/scripts/apply-pending.sh

# 2. Empresa "pruebas" y su administrador (admin.apps@trazent.mx)
node .github/scripts/seed-integracion-apps.mjs | psql -v ON_ERROR_STOP=1
```

**Cada vez que se van a correr pruebas** (dejar esta ventana abierta):

```powershell
# 3. API real en http://localhost:5000
$env:ASPNETCORE_ENVIRONMENT = "Pruebas"; $env:ASPNETCORE_URLS = "http://localhost:5000"
$env:Auth__SigningKey = "clave-local-de-pruebas-de-sistema-trazent-32-bytes-min"
$env:Tenants__pruebas__ConnectionString = "Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=trazent_local"
dotnet run --project Trazent.Api/Trazent.Api/Trazent.Api.csproj --no-launch-profile
```

**Comprobar que la API está encendida** (debe responder `Healthy`):

```powershell
(Invoke-WebRequest http://localhost:5000/health/ready -UseBasicParsing).Content
```

**Antes de las pruebas de sistema** (en otra ventana; se puede repetir, no duplica datos):

```powershell
# 4. Supervisora Laura, contratistas Carlos y Ana, sitios, asignaciones y tareas, creados a través de la API
node scripts/pruebas/sembrar-datos.mjs
```

Notas:

- `ASPNETCORE_ENVIRONMENT=Pruebas` evita que la API use el `appsettings.Development.json` personal de cada integrante.
- **Cloudinary (opcional):** para fotos de asistencia y evidencias (CP-S11…S14 y CP-M09) la API necesita
  `Cloudinary__CloudName`, `Cloudinary__ApiKey` y `Cloudinary__ApiSecret` (no se suben al repositorio). Con ellas,
  `node scripts/pruebas/sembrar-registros.mjs` crea asistencias y evidencias reales.
- Para ver los datos que generan las pruebas: panel web local
  (`$env:VITE_USE_MOCKS = "false"; $env:VITE_API_URL = "http://localhost:5000"; yarn workspace trazent-web dev` →
  http://localhost:5173/pruebas/login) o la extensión Database Client de VS Code sobre `trazent_local`.

## 4. Por tipo de prueba

### 4.1 Unitarias

| App   | Preparación         | Comando                                      | Resultado                            |
| ----- | ------------------- | -------------------------------------------- | ------------------------------------ |
| Web   | Solo `yarn install` | `yarn workspace trazent-web test`            | `web/test-results/unit-junit.xml`    |
| Móvil | Solo `yarn install` | `yarn workspace trazent-mobile test`         | `mobile/test-results/unit-junit.xml` |
| API   | .NET 10 SDK         | `dotnet test Trazent.Api/Trazent.Tests.Unit` | Resultado en consola                 |

Un solo archivo: `yarn workspace trazent-web test src/utils/__tests__/geo.test.ts`.

### 4.2 Integración

| Preparación                                         | Comando                                          |
| --------------------------------------------------- | ------------------------------------------------ |
| Pasos 1–3 de la sección 3 (API local **encendida**) | `yarn workspace trazent-web test:integration`    |
|                                                     | `yarn workspace trazent-mobile test:integration` |

- No hace falta definir variables: con una API en `localhost` se usa sola el administrador de prueba.
- Si en la ventana quedó `INTEGRATION_API_URL` apuntando a Render, las pruebas que crean datos salen **skipped**
  (protección para no escribir en producción). Solución: cerrar la ventana o
  `Remove-Item Env:INTEGRATION_* -ErrorAction SilentlyContinue`.
- Señal de éxito: la línea dice `(http://localhost:5000)` y el resultado es `Tests 9 passed (9)` en la web y `Tests 10 passed (10)` en la móvil.

### 4.3 Sistema — web (Playwright)

**Preparación:** pasos 1–4 de la sección 3 y, una vez, el navegador de Playwright:

```powershell
yarn workspace trazent-web exec playwright install chromium
```

**Ejecución visual** (la que va en el documento):

```powershell
yarn workspace trazent-web exec playwright test --ui                         # modo UI: lista de casos, pasos y capturas
yarn workspace trazent-web exec playwright test --headed --project=chromium  # Chrome visible
yarn workspace trazent-web exec playwright show-report                       # reporte HTML
```

Un solo caso: `yarn workspace trazent-web exec playwright test --headed --project=chromium -g "CP-S09"`.

Resultado esperado: **22 pasan, 4 omitidos** (CP-S11…S14 sin Cloudinary). CP-S26 cuenta como pasada porque está
marcada como **falla esperada** (error real de la app al cambiar la contraseña).

### 4.4 Sistema — móvil (Maestro en MEmu)

**Software (una vez):**

| Qué                                | Detalle                                                                                                                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Java 17 (Eclipse Temurin)          | Lo usan Gradle y Maestro                                                                                                                                                   |
| MEmu (Android 9, 64 bits)          | El Android donde corre la app; trae su propio `adb.exe` en `D:\Microvirt\MEmu`                                                                                             |
| SDK de Android en `C:\Android\Sdk` | `platform-tools`, `platforms;android-37.0`, `build-tools;37.0.0`, `ndk;27.1.12297006`, `cmake;3.22.1`, `cmake;3.31.6` (con `sdkmanager --licenses`)                        |
| Rutas largas de Windows            | PowerShell **como administrador**: `New-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force` |
| Maestro 2.x                        | Descomprimir en `C:\maestro`                                                                                                                                               |

**APK de pruebas (una vez, o cuando cambie el código de la app):** se compila en una copia del repositorio en
`C:\tz` (rutas cortas) con `EXPO_PUBLIC_USE_MOCKS=false` y `EXPO_PUBLIC_API_URL=http://127.0.0.1:5000`,
`usesCleartextTraffic` activado y `cmake.dir` en CMake 3.31.6; se instala con `adb install -r`. Los pasos exactos
están en `docs/pruebas-cicd-monitoreo.md` §4.4. Al instalar, en Google Play Protect elegir **No enviar**.

**Cada vez:**

1. API local encendida y datos sembrados (sección 3).
2. MEmu abierto y visible.
3. En la ventana de PowerShell donde se correrán las pruebas:

```powershell
$env:Path = "C:\maestro\maestro\bin;C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot\bin;D:\Microvirt\MEmu;$env:Path"
yarn workspace trazent-mobile test:e2e:memu
```

`test:e2e:memu` conecta adb a MEmu (`127.0.0.1:21503`), crea el puente `adb reverse tcp:5000 tcp:5000` (para que
`127.0.0.1:5000` dentro del Android llegue a la API de la PC) y corre los flujos excluyendo `camara` y `sin-red`.

Resultado esperado: **9 de 9 pasan** en ~1 min 48 s. Capturas en `mobile/test-results/maestro/`.

**Problemas comunes:**

| Síntoma                                         | Causa y solución                                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `maestro no se reconoce…`                       | Falta la línea `$env:Path = …` en esa ventana                                                        |
| Fallan todos los casos con inicio de sesión     | API apagada o se perdió `adb reverse` (se pierde al reiniciar MEmu); volver a correr `test:e2e:memu` |
| Todos fallan al instante después de interrumpir | Quedó colgado el driver de Maestro: `adb -s 127.0.0.1:21503 shell am force-stop dev.mobile.maestro`  |
| CP-M03 falla al escribir                        | MEmu cambia mayúsculas/espacios al teclear; el flujo usa un código simple (`ab`)                     |

## 5. Lo que hay que especificar de la app móvil

1. **Las pruebas de sistema móviles no corren en GitHub Actions.** Un emulador de Android en los servidores de
   GitHub es lento e inestable. Se ejecutan en la computadora de un integrante con MEmu, y la evidencia son las
   capturas de `mobile/test-results/maestro/` y la grabación de pantalla.
2. **En GitHub, la app móvil sí se valida en cada PR** con lint, tipos, pruebas unitarias e integración contra la API
   real (job `apps-integration`). Además, el CD genera el APK con EAS Build (entrega continua).
3. **CP-M09 (foto de asistencia) no corre en MEmu:** MEmu no tiene app de cámara y la API necesita Cloudinary.
4. **CP-M10 (sin conexión) no corre en MEmu:** activa el modo avión, y en MEmu adb/Maestro se conecta por la red del
   Android, así que se desconecta. Los dos corren en un emulador de Android Studio o en un celular por USB
   (`yarn workspace trazent-mobile test:e2e`).
5. **IT-M05 es falla esperada** por el mismo error de cambio de contraseña que CP-S26 en la web.
6. **Recordatorios de tareas por vencer** (agregados en Feature/mobile #24): avisos locales 24 h y 2 h antes del
   vencimiento. Se validan con la prueba unitaria `reminders.test.ts` (cálculo de los avisos) y con la integración
   **IT-M10** (la fecha límite guardada en PostgreSQL llega a la app y con ella se calculan los dos avisos). Una
   prueba de sistema no puede esperar horas a que llegue la notificación; en Maestro se comprueba que la app sigue
   funcionando con este cambio (CP-M11 cierra sesión, que ahora también borra los recordatorios).

## 6. Para el futuro (pantallas nuevas)

| Situación                                       | Qué pasa                                                                                                                                                                                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se agrega una pantalla nueva                    | CI corre lint, tipos, build y unitarias automáticamente                                                                                                                                                                            |
| La pantalla nueva rompe un flujo existente      | Lo detectan las pruebas de sistema web (26) y las de integración (19) en el PR                                                                                                                                                     |
| Se cambia un texto o botón que usan las pruebas | La prueba falla a propósito como aviso; se actualiza la prueba                                                                                                                                                                     |
| Probar el flujo de la pantalla nueva            | Agregar un caso: web en `web/e2e/*.spec.ts` (ayudantes `iniciarSesion`, `crearUsuario`, `crearSitio`, `crearTarea`); móvil en `mobile/.maestro/CP-Mxx_*.yaml` (subflujos `abrir-app`, `iniciar-sesion`, `entrar-como-contratista`) |
| La pantalla nueva es de la app móvil            | Su prueba de sistema se corre a mano con `test:e2e:memu` (no en GitHub)                                                                                                                                                            |
