# Trazent · Verificación de la API y la base de datos

| Campo         | Valor                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Alcance       | API GraphQL (`Trazent.Api/`) y base de datos (`db/`), con sus integraciones                                            |
| Responsable   | María G. Cobos Camacho                                                                                                 |
| Fecha         | 8 de diciembre de 2026                                                                                                 |
| Versión       | Rama `feature/maria`, commit `c031013` (incluye todo lo de `main` a esa fecha) más las correcciones de INC-08 a INC-10 |
| Referencias   | Contrato `docs/api-graphql.md` · Decisiones `PROJECT_CONTEXT.md` (D-xx)                                                |
| Fuera de este | Pruebas propias del panel web y de la app móvil: ver `docs/pruebas-cicd-monitoreo.md`                                  |

## 1. Resumen

La API cumple sus 19 criterios de aceptación. Los 56 casos funcionales pasan en Debug y en Release, y las tres fallas
de la primera corrida (formato de errores e incompatibilidad del contrato) quedaron corregidas (INC-08 a INC-10). Todas las reglas de negocio, la seguridad por
empresa y por rol, y las integraciones con Cloudinary, Expo y SignalR pasan en Debug y en Release.

| Bloque                                      | Aprobadas | Fallidas | Pendientes |
| ------------------------------------------- | --------- | -------- | ---------- |
| Pruebas funcionales contra la API (Debug)   | 56        | 0        | —          |
| Pruebas funcionales contra la API (Release) | 56        | 0        | —          |
| Reglas en la base de datos (SQL)            | 4         | 0        | —          |
| Esquema de base de datos                    | 2         | 0        | —          |
| Pruebas automáticas (xUnit) y calidad       | 4         | 0        | —          |
| Producción (Render)                         | 2         | 0        | —          |
| Permisos de la app (configuración y código) | 4         | 0        | —          |
| Comprobaciones que requieren otro ambiente  | —         | —        | 6          |

La primera corrida tuvo 3 fallas, las mismas en Debug y en Release: AUT-08, USR-04 y TAR-06. Se corrigieron (INC-08 a INC-10) y la segunda corrida, en los dos modos, dio 56 de 56. La sección 4 muestra el resultado final. Las pendientes no se pudieron ejecutar en este ambiente
y se describen en la sección 7.

## 2. Ambientes y cómo se ejecutó

| Ambiente    | Qué es                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------- |
| Debug       | API compilada en `Debug`, `ASPNETCORE_ENVIRONMENT=Development`, PostgreSQL 18 local (`trazentdev`) |
| Release     | La misma API compilada en `Release` (`dotnet build -c Release`), mismo PostgreSQL local            |
| Base limpia | Base nueva y vacía donde se aplican todos los scripts de `db/`, como hace el CI                    |
| Producción  | API publicada en `https://trazent.onrender.com` (solo comprobaciones de lectura)                   |

- **Integraciones reales:** las fotos se suben de verdad a Cloudinary (y se borran al terminar), las notificaciones se
  envían de verdad a Expo y el tiempo real usa conexiones WebSocket reales al hub de SignalR.
- **Segunda empresa:** para probar el aislamiento, la API se levantó con dos empresas en el catálogo: `demo` y `otra`.
- **Sesiones:** el inicio de sesión se prueba con usuarios reales (AUT-04 a AUT-10). Para el resto, los tokens se firman
  con la llave de desarrollo, para no depender de cambiar contraseñas en cada caso.
- **Notificaciones push:** se usa un token con formato de Expo que no pertenece a ningún teléfono. Expo responde
  `DeviceNotRegistered` y la API borra el token; que el token desaparezca prueba que la API sí hizo el envío.
- **Datos de prueba:** cada corrida crea sus propios sitios, usuarios y tareas con el prefijo `VERIF-` y los borra al
  terminar. Al final de las dos corridas quedaron 0 usuarios y 0 sitios de prueba en la base.

## 3. Criterios de aceptación

| ID        | Criterio                                                                                     | Casos                                   | Estado   |
| --------- | -------------------------------------------------------------------------------------------- | --------------------------------------- | -------- |
| CA-API-01 | Cada petición indica su empresa; una sesión no sirve en otra empresa                         | AUT-01 a AUT-03                         | Aprobado |
| CA-API-02 | Inicio de sesión con JWT; la contraseña temporal bloquea todo hasta cambiarla (D-17, D-25)   | AUT-04 a AUT-10                         | Aprobado |
| CA-API-03 | Cada operación valida el rol (administrador, supervisor, contratista)                        | ROL-01 a ROL-06, TAR-05, ASI-12, EVI-02 | Aprobado |
| CA-API-04 | El contratista solo registra asistencia en sitios asignados (D-15)                           | ROL-05, ASI-06                          | Aprobado |
| CA-API-05 | Una sola entrada abierta a la vez; una entrada deja de contar a las 16 h (D-33)              | ASI-07 a ASI-09, DB-01, DB-02           | Aprobado |
| CA-API-06 | La geocerca la calcula el servidor; GPS simulado o fuera del sitio queda para revisión       | ASI-03, DB-03, DB-04                    | Aprobado |
| CA-API-07 | Reenviar un registro con el mismo `clientId` no lo duplica                                   | ASI-04, TAR-02                          | Aprobado |
| CA-API-08 | Fotos con subida firmada, privadas y que no se pueden reemplazar                             | ASI-01, ASI-02, ASI-05, EVI-06          | Aprobado |
| CA-API-09 | Una tarea se completa solo con evidencia aprobada; reabrirla limpia la fecha (D-31, D-16)    | TAR-04, EVI-01, EVI-04, EVI-05          | Aprobado |
| CA-API-10 | Rechazar una asistencia o evidencia exige comentario                                         | ASI-10, ASI-11                          | Aprobado |
| CA-API-11 | Reporte de asistencias por rango (máximo 92 días), sitio y contratista                       | REP-01 a REP-03                         | Aprobado |
| CA-API-12 | El dashboard cuenta las asistencias del día                                                  | REP-04                                  | Aprobado |
| CA-API-13 | Notificaciones push en sitio asignado, revisiones y tareas; registro y baja del token        | SIT-02, ASI-11, EVI-03, DIS-01, DIS-02  | Aprobado |
| CA-API-14 | Avisos en tiempo real solo para quien corresponde                                            | RT-01 a RT-03                           | Aprobado |
| CA-API-15 | Correo único por empresa (D-18); el administrador reinicia contraseñas ajenas                | USR-01 a USR-03                         | Aprobado |
| CA-API-16 | Los errores usan los códigos del contrato (`BAD_USER_INPUT`, `FORBIDDEN`, `NOT_FOUND`, etc.) | USR-04, TAR-06                          | Aprobado |
| CA-API-17 | El esquema se crea completo en una base vacía y una segunda corrida no deja nada pendiente   | BD-05, BD-06                            | Aprobado |
| CA-API-18 | Compila en Release, pasan las pruebas automáticas y el formato                               | CAL-01 a CAL-04                         | Aprobado |
| CA-API-19 | La API publicada responde y aplica la regla de empresa                                       | PRD-01, PRD-02                          | Aprobado |

## 4. Casos de prueba y resultados

Resultado obtenido de la corrida Release. La corrida Debug dio el mismo veredicto en los 56 casos.

### 4.1 Empresa y autenticación

| ID     | Caso                                                            | Esperado                    | Obtenido                                            | Debug | Release |
| ------ | --------------------------------------------------------------- | --------------------------- | --------------------------------------------------- | ----- | ------- |
| AUT-01 | Petición a `/graphql` sin `X-Company-Code`                      | 400 `BAD_USER_INPUT`        | 400 `BAD_USER_INPUT`                                | ✅    | ✅      |
| AUT-02 | Empresa que no existe                                           | 404 `NOT_FOUND`             | 404 `NOT_FOUND`                                     | ✅    | ✅      |
| AUT-03 | Token de `demo` usado con `X-Company-Code: otra`                | 403 `FORBIDDEN`             | 403 `FORBIDDEN`                                     | ✅    | ✅      |
| AUT-04 | Login con credenciales incorrectas                              | `UNAUTHENTICATED`           | `UNAUTHENTICATED`                                   | ✅    | ✅      |
| AUT-05 | Operación protegida sin token                                   | Acceso denegado, sin datos  | `ACCESS_DENIED`                                     | ✅    | ✅      |
| AUT-06 | Login con la contraseña temporal de un usuario nuevo            | `mustChangePassword: true`  | `mustChangePassword: true`                          | ✅    | ✅      |
| AUT-07 | Con contraseña temporal, consultar tareas                       | `FORBIDDEN`                 | `FORBIDDEN`                                         | ✅    | ✅      |
| AUT-08 | `changePassword` con los campos del contrato (`current`, `new`) | Cambia la contraseña        | Cambia la contraseña (contrato corregido en INC-08) | ✅    | ✅      |
| AUT-09 | Panel web y app móvil mandan los mismos campos                  | `current` y `new`           | Los dos usan `current` y `new` (`types/dto.ts`)     | ✅    | ✅      |
| AUT-10 | Login después del cambio                                        | `mustChangePassword: false` | `mustChangePassword: false`                         | ✅    | ✅      |

### 4.2 Permisos por rol

| ID     | Caso                                  | Esperado             | Obtenido                     | Debug | Release |
| ------ | ------------------------------------- | -------------------- | ---------------------------- | ----- | ------- |
| ROL-01 | Contratista lista usuarios            | Acceso denegado      | `ACCESS_DENIED`              | ✅    | ✅      |
| ROL-02 | Supervisor crea un sitio              | Acceso denegado      | `ACCESS_DENIED`              | ✅    | ✅      |
| ROL-03 | Contratista consulta todas las tareas | Acceso denegado      | `ACCESS_DENIED`              | ✅    | ✅      |
| ROL-04 | Administrador registra una asistencia | Acceso denegado      | `ACCESS_DENIED`              | ✅    | ✅      |
| ROL-05 | Contratista consulta sus sitios       | Solo los 2 asignados | 2 sitios, sin el no asignado | ✅    | ✅      |
| ROL-06 | Supervisor reinicia una contraseña    | Acceso denegado      | `ACCESS_DENIED`              | ✅    | ✅      |

### 4.3 Usuarios

| ID     | Caso                                                       | Esperado                                   | Obtenido                                                                                | Debug | Release |
| ------ | ---------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------- | ----- | ------- |
| USR-01 | Crear usuario con un correo ya usado (otra capitalización) | `CONFLICT`                                 | `CONFLICT`                                                                              | ✅    | ✅      |
| USR-02 | `resetPassword` de un supervisor                           | Temporal nueva; la anterior deja de servir | 24 caracteres; login anterior `UNAUTHENTICATED`                                         | ✅    | ✅      |
| USR-03 | `resetPassword` de la propia cuenta                        | `BAD_USER_INPUT`                           | `BAD_USER_INPUT`                                                                        | ✅    | ✅      |
| USR-04 | Crear usuario sin el campo obligatorio `email`             | `BAD_USER_INPUT`                           | `BAD_USER_INPUT` «The Email field is required» (antes `MODEL_VALIDATION_ERROR`, INC-09) | ✅    | ✅      |

### 4.4 Sitios

| ID     | Caso                              | Esperado                   | Obtenido                        | Debug | Release |
| ------ | --------------------------------- | -------------------------- | ------------------------------- | ----- | ------- |
| SIT-01 | Crear un sitio con radio de 80 m  | Sitio creado con su radio  | Radio 80                        | ✅    | ✅      |
| SIT-02 | Asignar un contratista            | `true` y notificación push | `true`; envío a Expo confirmado | ✅    | ✅      |
| SIT-03 | Desasignar, y desasignar otra vez | `true` y luego `false`     | `true` / `false`                | ✅    | ✅      |

### 4.5 Tareas

| ID     | Caso                                            | Esperado                  | Obtenido                                                                   | Debug | Release |
| ------ | ----------------------------------------------- | ------------------------- | -------------------------------------------------------------------------- | ----- | ------- |
| TAR-01 | Supervisor crea una tarea con `clientId`        | Tarea `PENDING`           | `PENDING`                                                                  | ✅    | ✅      |
| TAR-02 | Reenviar la misma tarea con el mismo `clientId` | Misma tarea, sin duplicar | Mismo id; 1 fila en la base                                                | ✅    | ✅      |
| TAR-03 | Asignar la tarea a un supervisor                | `BAD_USER_INPUT`          | `BAD_USER_INPUT`                                                           | ✅    | ✅      |
| TAR-04 | Completar sin evidencia aprobada                | `BAD_USER_INPUT`          | `BAD_USER_INPUT`                                                           | ✅    | ✅      |
| TAR-05 | Un contratista consulta la tarea de otro        | `NOT_FOUND`               | `NOT_FOUND`                                                                | ✅    | ✅      |
| TAR-06 | Crear tarea sin el campo obligatorio `siteId`   | `BAD_USER_INPUT`          | `BAD_USER_INPUT` «The field 'siteId' is required» (antes HTTP 500, INC-10) | ✅    | ✅      |

### 4.6 Fotos y asistencia

| ID     | Caso                                                  | Esperado                               | Obtenido                                      | Debug | Release |
| ------ | ----------------------------------------------------- | -------------------------------------- | --------------------------------------------- | ----- | ------- |
| ASI-01 | El contratista pide la firma de subida                | Carpeta de su empresa, entrega privada | `trazent/demo/attendances`, `authenticated`   | ✅    | ✅      |
| ASI-02 | Registrar con una foto que no existe en Cloudinary    | `BAD_USER_INPUT`                       | `BAD_USER_INPUT` «Photo not found in storage» | ✅    | ✅      |
| ASI-03 | Entrada en un sitio asignado, en el centro            | Registrada `INSIDE`                    | `INSIDE`                                      | ✅    | ✅      |
| ASI-04 | Reenviar la misma entrada (mismo `clientId`)          | Mismo registro                         | Mismo id                                      | ✅    | ✅      |
| ASI-05 | Pedir otra firma para la foto de un registro guardado | `CONFLICT`                             | `CONFLICT`                                    | ✅    | ✅      |
| ASI-06 | Entrada en un sitio no asignado                       | `FORBIDDEN`                            | `FORBIDDEN`                                   | ✅    | ✅      |
| ASI-07 | Entrada en B con una entrada abierta en A             | `CONFLICT` con el nombre de A          | `CONFLICT` «Check out of … Sitio A…»          | ✅    | ✅      |
| ASI-08 | Salida en B sin entrada abierta en B                  | `BAD_USER_INPUT`                       | `BAD_USER_INPUT`                              | ✅    | ✅      |
| ASI-09 | Salida en A, donde está la entrada abierta            | Registrada                             | Registrada                                    | ✅    | ✅      |
| ASI-10 | Rechazar sin comentario                               | `BAD_USER_INPUT`                       | `BAD_USER_INPUT`                              | ✅    | ✅      |
| ASI-11 | Rechazar con comentario                               | `REJECTED` y notificación push         | `REJECTED`; envío a Expo confirmado           | ✅    | ✅      |
| ASI-12 | Cada contratista consulta sus asistencias             | Solo las propias                       | 2 propias; 0 para el otro contratista         | ✅    | ✅      |

### 4.7 Evidencias

| ID     | Caso                                                  | Esperado                                | Obtenido                            | Debug | Release |
| ------ | ----------------------------------------------------- | --------------------------------------- | ----------------------------------- | ----- | ------- |
| EVI-01 | Registrar la primera evidencia de una tarea pendiente | Registrada; la tarea pasa a en progreso | Registrada; estado de la tarea = 1  | ✅    | ✅      |
| EVI-02 | Otro contratista sube evidencia a esa tarea           | Rechazado                               | `FORBIDDEN`                         | ✅    | ✅      |
| EVI-03 | Aprobar la evidencia                                  | `APPROVED` y notificación push          | `APPROVED`; envío a Expo confirmado | ✅    | ✅      |
| EVI-04 | Completar la tarea con la evidencia aprobada          | `COMPLETED` con fecha                   | `COMPLETED`                         | ✅    | ✅      |
| EVI-05 | Reabrir la tarea                                      | `PENDING`, sin fecha de completado      | `PENDING`, `completedAt` vacío      | ✅    | ✅      |
| EVI-06 | URL de la foto en la consulta                         | Enlace firmado de entrega privada       | `…/image/authenticated/s--…--/…`    | ✅    | ✅      |

### 4.8 Reportes y dashboard

| ID     | Caso                                       | Esperado          | Obtenido                  | Debug | Release |
| ------ | ------------------------------------------ | ----------------- | ------------------------- | ----- | ------- |
| REP-01 | Reporte de hoy filtrado por el contratista | Sus 2 registros   | 2 filas                   | ✅    | ✅      |
| REP-02 | Rango con fecha final antes de la inicial  | `BAD_USER_INPUT`  | `BAD_USER_INPUT`          | ✅    | ✅      |
| REP-03 | Rango de más de 92 días                    | `BAD_USER_INPUT`  | `BAD_USER_INPUT`          | ✅    | ✅      |
| REP-04 | Resumen del dashboard                      | Cuenta las de hoy | Hoy 2, dentro 2, tareas 1 | ✅    | ✅      |

### 4.9 Dispositivos y tiempo real

| ID     | Caso                                                          | Esperado           | Obtenido           | Debug | Release |
| ------ | ------------------------------------------------------------- | ------------------ | ------------------ | ----- | ------- |
| DIS-01 | Registrar un token sin formato de Expo                        | `BAD_USER_INPUT`   | `BAD_USER_INPUT`   | ✅    | ✅      |
| DIS-02 | Quitar el token con contraseña temporal (antes del logout)    | `true`             | `true`             | ✅    | ✅      |
| RT-01  | Conectarse al hub `/hubs/events` sin token                    | Conexión rechazada | Rechazada (401)    | ✅    | ✅      |
| RT-02  | Crear una tarea con el contratista y el supervisor conectados | Aviso a los dos    | 1 aviso a cada uno | ✅    | ✅      |
| RT-03  | Otro contratista conectado al mismo tiempo                    | No recibe el aviso | 0 avisos           | ✅    | ✅      |

### 4.10 Base de datos

Las reglas se probaron directo en PostgreSQL, dentro de una transacción que se deshizo al terminar.

| ID    | Caso                                           | Esperado                              | Obtenido                        | Estado |
| ----- | ---------------------------------------------- | ------------------------------------- | ------------------------------- | ------ |
| BD-01 | Entrada nueva con otra de hace 17 h sin salida | Se acepta (ya no cuenta como abierta) | Aceptada                        | ✅     |
| BD-02 | Entrada nueva con otra abierta hace 1 h        | `CHECK_IN_ALREADY_OPEN`               | `CHECK_IN_ALREADY_OPEN`         | ✅     |
| BD-03 | Registro con ubicación simulada                | `requires_review = true`              | `true`                          | ✅     |
| BD-04 | Registro a 1.1 km de un sitio de 100 m         | Fuera de geocerca y para revisión     | Fuera (1) y revisión            | ✅     |
| BD-05 | Aplicar `apply-pending.sh` en una base vacía   | Termina sin errores                   | 101 de 101 scripts              | ✅     |
| BD-06 | Segunda corrida sobre la misma base            | Nada pendiente                        | «No hay migraciones pendientes» | ✅     |

### 4.11 Calidad y producción

| ID     | Caso                                                 | Esperado             | Obtenido                                    | Estado |
| ------ | ---------------------------------------------------- | -------------------- | ------------------------------------------- | ------ |
| CAL-01 | `dotnet build -c Release` de la solución             | Sin errores          | Sin errores                                 | ✅     |
| CAL-02 | Pruebas unitarias (xUnit, Release)                   | Todas pasan          | 13 de 13                                    | ✅     |
| CAL-03 | Pruebas de integración (xUnit, Release, base limpia) | Todas pasan          | 7 de 7                                      | ✅     |
| CAL-04 | `prettier --check .`                                 | Sin diferencias      | «All matched files use Prettier code style» | ✅     |
| PRD-01 | `GET https://trazent.onrender.com/health`            | 200 `Healthy`        | 200 `Healthy` (19 s: arranque en frío)      | ✅     |
| PRD-02 | `POST /graphql` en producción sin `X-Company-Code`   | 400 `BAD_USER_INPUT` | 400 `BAD_USER_INPUT`                        | ✅     |

## 5. Seguridad, permisos e integración

Resumen por tema de lo que ya está probado en la sección 4.

**Seguridad**

- **Aislamiento entre empresas:** sin encabezado, con empresa inexistente o con un token de otra empresa, la API no
  entrega datos (AUT-01 a AUT-03, PRD-02).
- **Sesiones:** credenciales inválidas, falta de token y contraseña temporal bloquean el acceso (AUT-04 a AUT-07).
  Reiniciar una contraseña cierra las sesiones del usuario (USR-02).
- **Fotos:** la llave de Cloudinary no sale del servidor; la firma vale para una foto, las fotos son privadas, se
  verifica que existan y no se pueden reemplazar (ASI-01, ASI-02, ASI-05, EVI-06).
- **Datos ajenos:** un contratista no ve ni modifica tareas, asistencias ni evidencias de otro (TAR-05, ASI-12, EVI-02),
  y no recibe sus avisos en tiempo real (RT-03).

**Permisos por rol:** ROL-01 a ROL-06 cubren las tres direcciones: contratista sin acceso al panel, supervisor sin
acceso a la administración y administrador sin operaciones de contratista.

**Permisos de la app móvil:** se revisó la configuración y el código; la prueba en un teléfono queda pendiente
(sección 7).

| ID     | Comprobación                                                           | Resultado                                                | Estado |
| ------ | ---------------------------------------------------------------------- | -------------------------------------------------------- | ------ |
| PER-01 | No se pide ubicación en segundo plano                                  | `mobile/app.json` sin `ACCESS_BACKGROUND_LOCATION`       | ✅     |
| PER-02 | Galería y micrófono desactivados                                       | `photosPermission: false`, `microphonePermission: false` | ✅     |
| PER-03 | La app no abre la galería ni pide ubicación en segundo plano en código | 0 usos en `mobile/src`                                   | ✅     |
| PER-04 | Cada permiso revisa si se negó antes de usar el sensor                 | `camera.ts`, `location.ts` y `notifications.ts`          | ✅     |

**Integraciones externas**

| Servicio          | Qué se probó                                                                    | Casos                   |
| ----------------- | ------------------------------------------------------------------------------- | ----------------------- |
| Cloudinary        | Firma, subida real, validación de existencia, URL firmada y borrado al terminar | ASI-01 a ASI-05, EVI-06 |
| Expo Push Service | Envío real en 4 eventos y borrado del token que Expo reporta como no registrado | SIT-02, ASI-11, EVI-03  |
| SignalR           | Autenticación del hub, grupos por usuario y por staff                           | RT-01 a RT-03           |
| PostgreSQL        | Esquema completo desde cero y reglas en funciones                               | BD-01 a BD-06           |
| Render            | API publicada en línea                                                          | PRD-01, PRD-02          |

## 6. Incidencias y seguimiento

| ID     | Detectada  | Descripción                                                                                                                    | Corrección                                                                                                                                   | Estado                          |
| ------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| INC-01 | 2026-11-29 | El login respondía error interno: `20261128_173003` recreó `get_user_by_id` sin la columna `must_change_password`              | Función nueva `20261129_080000_get_user_by_id_with_flag_and_specialty.sql`                                                                   | Cerrada (AUT-06)                |
| INC-02 | 2026-12-03 | El nombre del sitio en el error de D-33 no llegaba: Npgsql oculta el `DETAIL` de los errores                                   | El nombre viaja en `HINT`                                                                                                                    | Cerrada (ASI-07)                |
| INC-03 | 2026-12-03 | `sites.assign` y `sites.unassign` devolvían `String`; el contrato dice `Boolean`                                               | Cambiado a `Boolean`                                                                                                                         | Cerrada (SIT-02, SIT-03)        |
| INC-04 | 2026-12-03 | Reenviar una tarea creada sin conexión la duplicaba                                                                            | `clientId` opcional en `tasks.create`, idempotente                                                                                           | Cerrada en la API (TAR-02)      |
| INC-05 | 2026-12-03 | La imagen Docker corría como root                                                                                              | `USER $APP_UID` en `Trazent.Api/dockerfile`                                                                                                  | Corregida, sin verificar (P-04) |
| INC-06 | 2026-12-04 | Las pruebas de integración no corrían en local (buscaban la contraseña del contenedor del CI)                                  | Base local `trazent_ci` y conexión por `TEST_DB_CONNECTION`, sin cambiar el código                                                           | Cerrada (CAL-03)                |
| INC-07 | 2026-12-06 | La app móvil no reconoce la notificación `attendance_reviewed`: llega, pero al tocarla no abre ninguna pantalla                | Agregar el caso en `mobile/src/features/notifications/pushData.ts` (responsable: app móvil)                                                  | Abierta                         |
| INC-08 | 2026-11-29 | El contrato decía `currentPassword`/`newPassword` en `ChangePasswordInput`; la API, el panel y la app usan `current`/`new`     | Se corrigió el contrato (`docs/api-graphql.md`), que era el único distinto; cambiar la API habría roto a los dos clientes                    | Cerrada (AUT-08, AUT-09)        |
| INC-09 | 2026-12-08 | Un campo de texto obligatorio que falta responde `MODEL_VALIDATION_ERROR`, que no está en la lista de códigos del contrato     | `AppControllerBase.InvalidInput()` responde `BAD_USER_INPUT` con el primer mensaje de validación                                             | Cerrada (USR-04)                |
| INC-10 | 2026-12-03 | Un campo obligatorio de tipo `ID` que falta (por ejemplo `siteId`) responde HTTP 500 en lugar de `BAD_USER_INPUT`              | Middleware al inicio del pipeline de GraphQL (`GraphQL/ContractInputErrors.cs`) que lo convierte en `BAD_USER_INPUT` con el nombre del campo | Cerrada (TAR-06)                |
| INC-11 | 2026-12-03 | El panel web todavía no manda `clientId` al crear tareas, así que la protección contra duplicados aún no aplica desde el panel | Generar el `clientId` en el panel (responsable: panel web)                                                                                   | Abierta                         |

Quedan abiertas dos incidencias, y ninguna es de la API: INC-07 (la app móvil no abre la pantalla con la
notificación de asistencia rechazada) e INC-11 (el panel no manda `clientId` al crear tareas).

## 7. Pendientes

Comprobaciones que no se pudieron ejecutar en este ambiente.

| ID   | Qué falta                                                                                  | Por qué no se ejecutó                              | Cómo cerrarla                                                            |
| ---- | ------------------------------------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------ |
| P-01 | Ver llegar la notificación a un teléfono y tocarla                                         | Requiere el APK instalado en un teléfono de prueba | Con el APK de EAS: aprobar una evidencia y capturar el aviso             |
| P-02 | Diálogos de permisos y comportamiento al negarlos en el teléfono                           | Requiere un teléfono Android                       | Lista de evidencias del Entregable 6                                     |
| P-03 | Suite funcional completa contra producción (Render + Neon)                                 | Crearía datos en la base real de la empresa        | Ejecutarla con una empresa de pruebas en producción                      |
| P-04 | Que la imagen Docker arranque como usuario sin privilegios                                 | Docker Desktop no estaba corriendo                 | `docker build` y `docker run … id`; o revisar el primer deploy en Render |
| P-05 | Que la función de D-33 con ventana de 16 h esté aplicada en Neon                           | Solo se tiene acceso a la base local               | Revisar la ejecución de `db-deploy` en GitHub Actions                    |
| P-06 | Revisión de los recibos de Expo y limpieza de tokens viejos (`delete_stale_device_tokens`) | Mejora opcional no implementada                    | Tarea programada que lea los recibos de Expo                             |

## 8. Evidencias

- **Resultados de las corridas:** la tabla de la sección 4 es la salida de las dos corridas (Debug y Release) del 8 de
  diciembre de 2026. Cada caso registró el resultado esperado, el obtenido y si coincidieron.
- **Pruebas automáticas:** `dotnet test` de `Trazent.Tests.Unit` (13) y `Trazent.Tests.Integration` (7), en Release.
- **Esquema:** salida de `bash scripts/apply-pending.sh` en una base vacía (101 scripts) y en la segunda corrida.
- **Producción:** respuestas de `/health` y `/graphql` de `https://trazent.onrender.com`.
- **Capturas de pantalla** del teléfono y del panel: se agregan en `docs/evidencias/capturas/` al cerrar P-01 y P-02.

Para repetir las pruebas automáticas en local (desde la raíz, en Git Bash):

```bash
set -a && . db/.env && set +a
TEST_DB_CONNECTION="Host=localhost;Port=$PGPORT;Username=$PGUSER;Password=$PGPASSWORD;Database=trazent_ci" \
  dotnet test Trazent.Api/Trazent.Tests.Integration -c Release
dotnet test Trazent.Api/Trazent.Tests.Unit -c Release
```
