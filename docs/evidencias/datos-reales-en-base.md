# Evidencia: las pruebas de sistema escriben datos reales en PostgreSQL

Fecha: 6 de diciembre de 2026. Base local de pruebas `trazent_local` (PostgreSQL 17), API .NET en
`http://localhost:5000`, empresa `pruebas`. Sin modo simulado: el panel web y la app móvil hablan con la API
real y la API con la base.

**Método:** se contaron los registros de cada tabla antes y después de cada corrida, y se listaron los registros
nuevos por su fecha de creación. Las consultas están al final, y se pueden repetir en la extensión Database Client
de VS Code (conexión `localhost:5432`, base `trazent_local`) o con `psql`.

## 1. Conteo de registros antes y después

| Tabla                     | Antes (01:32:35) | Después de la web (01:33:49) | Después de la móvil (01:35:50) |
| ------------------------- | ---------------: | ---------------------------: | -----------------------------: |
| usuarios                  |               55 |                  59 (**+4**) |                             59 |
| sitios                    |               55 |                  59 (**+4**) |                             59 |
| tareas                    |               36 |                  39 (**+3**) |                             39 |
| asignaciones de sitio     |                5 |       5 (asignada y quitada) |                              5 |
| sesiones (refresh tokens) |              556 |                594 (**+38**) |                   600 (**+6**) |
| asistencias               |                0 |                            0 |                              0 |
| evidencias                |                0 |                            0 |                              0 |

- **Web (Playwright):** 26 casos → 22 pasan, 4 omitidos (CP-S11…S14 necesitan fotos en Cloudinary). En 1.1 min
  creó 4 usuarios, 4 sitios, 3 tareas y abrió 38 sesiones.
- **Móvil (Maestro en MEmu):** 9 casos → 9 pasan. En 1 min 50 s abrió 6 sesiones reales (la app solo lee tareas y
  sitios, no los crea).
- Asistencias y evidencias siguen en 0: crearlas exige subir la foto a Cloudinary, que la API local no tiene configurado.

## 2. Qué escribió cada prueba web

**Usuarios**

| Nombre                 | Correo                            | Rol         | Estado | Debe cambiar clave | Creado   | Modificado |
| ---------------------- | --------------------------------- | ----------- | ------ | ------------------ | -------- | ---------- |
| MARIO EDITADO MXBLDBOU | mario.mxbl31ou@pruebas.trazent.mx | Contratista | Activo | sí                 | 01:32:50 | 01:32:54   |
| Rosa Inactiva mxbldbou | rosa.mxbl31ou@pruebas.trazent.mx  | Supervisor  | Activo | sí                 | 01:32:54 | 01:32:56   |
| Pedro Nuevo mxbldbou   | pedro.mxbl31ou@pruebas.trazent.mx | Supervisor  | Activo | **no**             | 01:33:06 | 01:33:07   |
| SOFÍA PRUEBA MXBLDBOU  | sofia.mxbl31ou@pruebas.trazent.mx | Contratista | Activo | sí                 | 01:33:40 | —          |

- **CP-S19:** Mario fue creado y 4 s después editado desde el panel (el formulario guarda el nombre en mayúsculas).
- **CP-S20:** Rosa fue desactivada y reactivada: queda `Activo` con fecha de modificación.
- **CP-S26:** Pedro aparece con "debe cambiar clave = no": **la contraseña sí se cambió en la base**, aunque la
  pantalla mostró "Tu sesión expiró". Esto confirma el error real que documenta la prueba (falla esperada).
- **CP-S15:** Sofía, dada de alta desde el panel, queda con contraseña temporal pendiente de cambiar.

**Sitios**

| Sitio                     | Dirección                     | Radio | Activo | Creado   | Modificado |
| ------------------------- | ----------------------------- | ----: | ------ | -------- | ---------- |
| TALLER ORIENTE MXBL31OU   | AV. REFORMA 455, HERMOSILLO   | 100 m | sí     | 01:32:56 | 01:32:58   |
| Almacén Poniente mxbl31ou | Calle de Prueba 1, Hermosillo | 100 m | sí     | 01:32:58 | —          |
| Patio Sur mxbl31ou        | Calle de Prueba 1, Hermosillo | 100 m | sí     | 01:33:00 | 01:33:02   |
| BODEGA SUR MXBL31OU       | —                             | 100 m | sí     | 01:33:41 | —          |

- **CP-S21:** la dirección de Taller Oriente quedó como "AV. REFORMA 455", la que escribió la prueba.
- **CP-S22:** a Almacén Poniente se le asignó y quitó a Ana: la tabla de asignaciones vuelve a 5.
- **CP-S23:** Patio Sur fue desactivado y reactivado (tiene fecha de modificación).
- **CP-S16:** Bodega Sur, creado desde el formulario del panel.

**Tareas**

| Tarea                                          | Contratista | Sitio        | Estado    | Creada por                   | Creada   | Modificada |
| ---------------------------------------------- | ----------- | ------------ | --------- | ---------------------------- | -------- | ---------- |
| Pintura de barandal mxbl31ou                   | Ana Torres  | Planta Norte | Pendiente | Administrador de integración | 01:33:02 | 01:33:04   |
| PRUEBA DE SISTEMA MXBL31OU: LIMPIEZA DE BODEGA | Ana Torres  | Planta Norte | Pendiente | Laura Méndez                 | 01:33:33 | —          |
| Revisión de extintores mxbl31ou                | Ana Torres  | Planta Norte | Pendiente | Administrador de integración | 01:33:33 | —          |

- **CP-S24:** "Pintura de barandal" fue cancelada y reabierta: vuelve a `Pendiente` con fecha de modificación.
- **CP-S09:** la tarea "PRUEBA DE SISTEMA…" aparece **creada por Laura Méndez**, la supervisora que la asignó desde
  el panel.
- **CP-S10:** "Revisión de extintores" se creó para revisar los filtros por estado.

## 3. Sesiones abiertas por la app móvil

| Usuario      | Inicio de sesión | Cerrada o renovada |
| ------------ | ---------------- | ------------------ |
| Laura Méndez | 01:34:52         | —                  |
| Carlos Ruiz  | 01:35:10         | 01:35:13           |
| Carlos Ruiz  | 01:35:13         | 01:35:21           |
| Carlos Ruiz  | 01:35:21         | 01:35:29           |
| Carlos Ruiz  | 01:35:29         | 01:35:40           |
| Carlos Ruiz  | 01:35:40         | 01:35:48           |

- **CP-M04:** Laura (supervisora) inicia sesión en la app; la API le da sesión y la app la rechaza ("solo contratistas").
- **CP-M05…M08:** Carlos inicia sesión y, en cada prueba, la app renueva su token: cada sesión se cierra cuando la
  reemplaza la siguiente (rotación del refresh token).
- **CP-M11:** al cerrar sesión, la última sesión de Carlos queda revocada (01:35:48).

**Observación:** la sesión que la API le dio a Laura en la app no se revoca; queda válida hasta que vence aunque la app
no la use. No afecta a las pruebas, pero se puede comentar al equipo (la app podría cerrar esa sesión al rechazarla).

## 4. Consultas usadas

```sql
-- Conteo por tabla
SELECT 'usuarios' AS tabla, count(*) AS registros FROM users
UNION ALL SELECT 'sitios', count(*) FROM sites
UNION ALL SELECT 'tareas', count(*) FROM tasks
UNION ALL SELECT 'asignaciones de sitio', count(*) FROM site_assignments
UNION ALL SELECT 'sesiones (refresh tokens)', count(*) FROM refresh_tokens
UNION ALL SELECT 'asistencias', count(*) FROM attendances
UNION ALL SELECT 'evidencias', count(*) FROM evidences;

-- Usuarios creados en un intervalo
SELECT full_name, email,
       CASE role WHEN 0 THEN 'Administrador' WHEN 1 THEN 'Supervisor' ELSE 'Contratista' END AS rol,
       CASE status WHEN 0 THEN 'Activo' ELSE 'Inactivo' END AS estado,
       must_change_password, created_at, updated_at
FROM users WHERE created_at BETWEEN '<inicio>' AND '<fin>' ORDER BY created_at;

-- Tareas con contratista, sitio y quién las creó
SELECT t.title, u.full_name AS contratista, s.name AS sitio, t.status, c.full_name AS creada_por, t.created_at, t.updated_at
FROM tasks t
JOIN users u ON u.id = t.assigned_to_id
JOIN sites s ON s.id = t.site_id
JOIN users c ON c.id = t.created_by_id
WHERE t.created_at BETWEEN '<inicio>' AND '<fin>' ORDER BY t.created_at;

-- Sesiones abiertas en un intervalo
SELECT u.full_name, r.created_at, r.revoked_at
FROM refresh_tokens r JOIN users u ON u.id = r.user_id
WHERE r.created_at BETWEEN '<inicio>' AND '<fin>' ORDER BY r.created_at;
```

Ninguna consulta muestra contraseñas ni tokens: la base solo guarda su hash y aquí no se seleccionan.
