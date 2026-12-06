# Trazent · App del contratista

App móvil de Trazent para el **contratista**, hecha con **Expo SDK 58 + React Native 0.88 + TypeScript + Expo Router**.
Registra entrada y salida con foto y GPS, muestra las tareas asignadas y envía evidencias, también sin conexión.

Puede trabajar con la API real (es lo que usa el APK distribuido) o con **datos simulados** para desarrollar sin
backend: mismas cuentas, sitios y tareas que el panel web.

## Versión distribuida

| Dato                  | Valor                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Paquete               | `mx.trazent.app`                                                                                                   |
| Versión               | 1.0.0 (código 1)                                                                                                   |
| Plataforma objetivo   | Android 7.0 (API 24) o superior, con cámara y GPS                                                                  |
| Formato               | APK firmado, distribución interna de EAS (enlace y código QR)                                                      |
| API                   | https://trazent.onrender.com                                                                                       |
| Descarga (4 dic 2026) | [Build en expo.dev](https://expo.dev/accounts/corick/projects/trazent/builds/228d18b0-fd13-46be-bd6e-768529fe8649) |

Cada compilación nueva genera otro enlace; actualiza esta tabla cuando cambie.

## Cómo correrla

Las dependencias se instalan **desde la raíz del monorepo** (`D:\Trazent`):

```bash
yarn install
yarn workspace trazent-mobile typecheck
```

La app usa módulos nativos (cámara, GPS, SQLite, almacén seguro), así que necesita un
**development build**; Expo Go no basta.

```bash
cd mobile
npx expo run:android          # build local (requiere Android Studio)
# o en la nube:
npx eas-cli@latest build --profile development --platform android
npx expo start                # después, para desarrollar con recarga en vivo
```

Copia `.env.example` como `.env` para configurar la API.

## Compilar y distribuir el APK

El APK que se entrega a los contratistas se compila en la nube con **EAS Build**, perfil `preview` de `eas.json`.
Ese perfil fija `EXPO_PUBLIC_API_URL=https://trazent.onrender.com` y `EXPO_PUBLIC_USE_MOCKS=false`, así que el APK
siempre usa la API real.

```bash
cd mobile                                   # siempre desde mobile/, no desde la raíz
npx eas-cli@latest login                    # cuenta corick
npx eas-cli@latest build -p android --profile preview
```

Al terminar, EAS muestra el enlace y el QR de descarga. Comparte ese enlace: es la distribución.

- Si EAS pregunta por el _Android application id_, estás en la carpeta equivocada: cancela y entra a `mobile/`.
- La llave de firma (keystore) y la clave FCM V1 viven en las credenciales del proyecto en EAS, no en el repositorio.
  Con la misma llave, una versión nueva se instala encima de la anterior sin perder datos.
- No cambies `extra.eas.projectId` ni `owner` en `app.json`, ni `google-services.json`: deben ser del proyecto
  `corick/trazent` y del proyecto de Firebase `trazent-61221`. Si no coinciden, el build falla o las notificaciones
  no llegan.

| Archivo                            | Dónde vive                    | Para qué                                                     |
| ---------------------------------- | ----------------------------- | ------------------------------------------------------------ |
| APK                                | Página del build en EAS       | Instalable para los contratistas                             |
| `app.json`                         | Repositorio                   | Nombre, ícono, paquete, permisos y sus textos                |
| `eas.json`                         | Repositorio                   | Perfiles de compilación (`development`, `preview`)           |
| `google-services.json`             | Repositorio                   | Configuración de Firebase Cloud Messaging (no es secreto)    |
| Keystore                           | Credenciales del proyecto EAS | Firma del APK                                                |
| Clave de cuenta de servicio FCM V1 | Credenciales del proyecto EAS | Envío de notificaciones. Es secreta: nunca va al repositorio |

## Instalar en un teléfono

**Requisitos:** Android 7.0 o superior con cámara y GPS, internet para descargar e iniciar sesión, unos 100 MB
libres, y una cuenta de contratista con el código de su empresa.

1. Abre el enlace de descarga en el teléfono o escanea el QR de la página del build.
2. Toca **Instalar** y abre el APK descargado.
3. Si Android avisa que no puede instalar apps de origen desconocido: **Configuración** → **Permitir de esta
   fuente** y regresa.
4. Toca **Instalar**. Si Play Protect avisa que la app no viene de la tienda, elige **Instalar de todas formas**.
   Si la bloquea sin esa opción, desactívalo un momento: Play Store → foto de perfil → **Play Protect** → engrane →
   desactiva **Analizar apps con Play Protect**. Instala Trazent y vuelve a activarlo enseguida.
5. Abre Trazent, escribe el código de la empresa e inicia sesión. Si la cuenta es nueva, pide cambiar la contraseña
   temporal.

La API está en el plan gratuito de Render: el primer inicio de sesión puede tardar alrededor de un minuto mientras se
reactiva.

**Actualizar:** instala el APK nuevo encima del anterior. **Desinstalar:** los registros que sigan en la cola sin
conexión se pierden.

## Cuenta de demostración

| Dónde                         | Código de empresa | Correo                   | Contraseña   |
| ----------------------------- | ----------------- | ------------------------ | ------------ |
| APK / API real                | `demo`            | `contratista@trazent.mx` | `Contra1234` |
| Datos simulados (`USE_MOCKS`) | `demo`            | `contratista@trazent.mx` | `demo1234`   |

Con datos simulados también está el botón «Entrar con la cuenta de demostración». Los administradores y
supervisores no pueden entrar: usan el panel web.

**Para la demo** (solo con datos simulados o en un development build):

- En _Asistencia_ puedes simular una ubicación dentro o fuera de la geocerca, o usar el GPS real.
- En _Perfil_, «Simular sin conexión» guarda los registros en el teléfono. Al desactivarlo se envían solos.

## Permisos

La app pide solo lo que necesita una función concreta, en el momento en que se usa, con un texto propio.

| Permiso                                                      | Para qué                                                               | Cuándo se pide                                  | Si se niega                                                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Ubicación (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`) | Validar la geocerca al registrar asistencia y detectar ubicación falsa | Al tocar «Obtener mi ubicación» en Asistencia   | «Sin permiso de ubicación…»: no se registra asistencia; tareas, evidencias y perfil siguen funcionando |
| Cámara (`CAMERA`)                                            | Foto de asistencia (frontal) y fotos de evidencia                      | Al tocar «Tomar foto de asistencia / evidencia» | «Sin permiso de cámara…»: no se toman fotos; la app no se cierra                                       |
| Notificaciones (`POST_NOTIFICATIONS`, Android 13+)           | Avisos de sitio asignado, evidencia aprobada y tarea completada        | Al iniciar sesión                               | La app funciona igual; no llegan avisos y el token no se registra                                      |

- **Ubicación aproximada** (Android 12+): la precisión supera el radio de la geocerca, la app muestra «Ubicación poco
  precisa» y el registro queda para revisión del supervisor.
- **Se conceden al instalar:** `INTERNET` (API y Cloudinary), `ACCESS_NETWORK_STATE` (cola sin conexión), `VIBRATE`
  y `RECEIVE_BOOT_COMPLETED` (notificaciones). Los agregan las librerías al compilar.
- **No se piden, a propósito:** ubicación en segundo plano (no se rastrea al contratista), galería (las fotos se toman
  en el momento), micrófono, contactos y almacenamiento.
- **Reactivar un permiso negado** (tras «No volver a preguntar» Android ya no muestra el diálogo): Ajustes →
  Aplicaciones → Trazent → Permisos (ubicación con «Usar ubicación precisa», cámara) o → Notificaciones.

**Configuración:**

| Dónde                                    | Qué hace                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| `app.json` → `android.permissions`       | Declara la ubicación en primer plano                                                          |
| `app.json` → plugin `expo-location`      | Texto del permiso de ubicación                                                                |
| `app.json` → plugin `expo-image-picker`  | Texto de la cámara; `photosPermission` y `microphonePermission` en `false`                    |
| `app.json` → plugin `expo-notifications` | Notificaciones y color del ícono de aviso                                                     |
| `src/device/location.ts`, `camera.ts`    | Piden el permiso justo antes de usarlo; si se niega lanzan el mensaje que muestra la pantalla |
| `src/device/notifications.ts`            | Canal «Avisos de Trazent», permiso y token; sin permiso devuelve `null` y la app sigue        |

## Problemas comunes

| Síntoma                                    | Solución                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| «La aplicación no se instaló»              | Hay otra versión firmada con otra llave (p. ej. un development build): desinstálala primero      |
| Play Protect bloquea la instalación        | Desactiva «Analizar apps con Play Protect», instala y vuelve a activarlo                         |
| No aparece la opción para instalar el APK  | Ajustes → Aplicaciones → (navegador o Archivos) → Instalar apps desconocidas → Permitir          |
| EAS pide un _Android application id_ nuevo | Estás compilando desde la raíz: cancela y corre el comando en `mobile/`                          |
| No llegan notificaciones                   | Permiso de notificaciones activo, APK compilado con el `google-services.json` de `trazent-61221` |
| La app se cierra al abrir cámara o GPS     | Estás en Expo Go: usa un development build o el APK                                              |

## Estructura

```
src/
├─ app/                 SOLO rutas (Expo Router). Cada archivo es una pantalla
│  ├─ _layout.tsx       Proveedores y protección: sin sesión solo existe /login
│  ├─ login.tsx
│  └─ (app)/            Pantallas con sesión
│     ├─ _layout.tsx    Stack + cola sin conexión (OfflineProvider)
│     ├─ (tabs)/        Pestañas nativas: Inicio, Asistencia, Mis tareas, Perfil
│     └─ tarea/[taskId].tsx
├─ features/            Lógica por funcionalidad: hooks + componentes propios
│  ├─ auth/  attendance/  tasks/  evidences/
├─ offline/             SQLite, cola de envíos (outbox) y sincronización
├─ device/              Cámara, GPS y archivos. Las pantallas no llaman a Expo directamente
├─ services/            Cliente HTTP, servicios de la API y llaves de TanStack Query
├─ ui/                  Componentes genéricos (atoms / molecules)
├─ mocks/               API y datos simulados
├─ types/               Modelos y DTOs (mismos enums smallint que la web y la DB)
├─ theme/  utils/  config/
```

**Reglas de dependencias:**

- El flujo es `app` → `features` → `ui` / `services` / `device` / `offline`.
- Una feature no importa a otra.
- Nada que no sea pantalla va dentro de `src/app`.

## Sin conexión (patrón outbox)

Al registrar una asistencia o subir una evidencia sin señal (o si el envío falla por la red):

1. La foto se copia a la carpeta de documentos del teléfono, de donde el sistema no la borra.
2. La operación se guarda en la tabla `outbox` de SQLite, con su `clientId` (UUID).
3. Al volver la señal o al abrir la app, `offline/sync.ts` envía la cola en orden.
4. La API usa el `clientId` para no duplicar si un envío se repite.

Si la API rechaza un registro con un error 4xx, este queda marcado en _Perfil_ para que el usuario lo revise.

## Pasar a la API real

1. En `.env`, pon `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_USE_MOCKS=false`.
2. Las consultas GraphQL están en `src/services/index.ts` y siguen el contrato de
   [`docs/api-graphql.md`](../docs/api-graphql.md). Si la API cambia un nombre, solo se ajusta ahí.
3. Las fotos se suben directo a Cloudinary con una firma que da la API (`src/services/imageUpload.ts`); a la API
   solo llega su `public_id`. La cola sin conexión no cambia: el servicio hace los tres pasos al sincronizar.
4. Ante `UNAUTHENTICATED`, `src/services/graphql.ts` renueva el token con el refresh token y repite la petición.

## Notificaciones push

La app registra su token de **Expo Push Service** al iniciar sesión (`src/features/notifications`). Para que funcione:

1. El proyecto ya está vinculado a EAS (`corick/trazent`, `projectId` en `app.json`).
2. Firebase: proyecto `trazent-61221`, app Android `mx.trazent.app`, API de Cloud Messaging V1 habilitada. Su
   `google-services.json` está en `mobile/` y la clave de cuenta de servicio FCM V1 está cargada en las credenciales
   de EAS (`npx eas-cli@latest credentials`). Los dos deben ser del mismo proyecto de Firebase.
3. Solo funciona en el APK o en un development build: Expo Go no recibe notificaciones en Android.
4. Prueba: copia el token `ExponentPushToken[...]` guardado en la base y envíate un aviso desde
   https://expo.dev/notifications.
