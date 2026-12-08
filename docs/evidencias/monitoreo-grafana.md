# Evidencia: monitoreo de Trazent (métricas, registros y trazas)

Material para la sección de **Monitoreo de software** del documento. Explica qué se configuró, cómo viaja la
información y cómo se ve en Grafana. Las capturas reales están en `docs/evidencias/capturas/monitoreo/`.

> Ninguna captura ni texto de este archivo muestra el token de Grafana Cloud ni el encabezado `Authorization`.

## 1. Herramientas

| Herramienta                        | Para qué se usa                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **OpenTelemetry** (.NET)           | Estándar abierto que la API usa para generar métricas, registros y trazas.                             |
| **OTLP** (protocolo)               | Formato con el que la API envía los tres tipos de datos a Grafana Cloud.                               |
| **Grafana Cloud** (plan libre)     | Recibe y guarda los datos: **Prometheus/Mimir** (métricas), **Loki** (registros), **Tempo** (trazas).  |
| **Grafana**                        | Interfaz para consultar (Explore), ver el tablero (Dashboard) y la vista de Application Observability. |
| **GitHub Actions** (`monitor.yml`) | Monitoreo sintético: cada 30 min revisa que producción responda y abre un issue si falla.              |
| **Health checks** de ASP.NET       | `/health` (API viva) y `/health/ready` (API + conexión a la base de cada empresa).                     |

## 2. Cómo viaja la información

```
App móvil / Panel web
        │  peticiones GraphQL (POST /graphql)
        ▼
API .NET en Render  ── OpenTelemetry genera ──►  métricas · registros · trazas
        │                                                │
        │ consultas SQL (Npgsql)                         │ OTLP (http/protobuf), cada 30 s
        ▼                                                ▼
PostgreSQL en Neon                          Grafana Cloud (stack neatcat3123)
                                            ├─ Prometheus/Mimir → métricas
                                            ├─ Loki            → registros
                                            └─ Tempo           → trazas
                                                         │
                                                         ▼
                                     Grafana: Explore · Dashboard · Application Observability
```

## 3. Qué se configuró

### 3.1 En el código de la API

- **Paquetes** (`Trazent.Api.csproj`): `OpenTelemetry.Extensions.Hosting`, `OpenTelemetry.Exporter.OpenTelemetryProtocol`,
  `OpenTelemetry.Instrumentation.AspNetCore`, `OpenTelemetry.Instrumentation.Http` y `OpenTelemetry.Instrumentation.Runtime`.
- **`Observability/ObservabilityExtensions.cs`**, activado en `Program.cs` con `builder.AddTrazentObservability()` y
  `app.MapTrazentHealthChecks()`:

| Pilar         | Qué se recolecta                                                                                                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Métricas**  | Duración y código de cada petición HTTP (ASP.NET Core), servidor Kestrel, runtime de .NET (memoria, GC, excepciones), llamadas HTTP salientes y PostgreSQL (Npgsql: consultas, duración, conexiones del pool). |
| **Registros** | Todos los `ILogger` de la API (por ejemplo errores de conexión a la base, fallos de notificaciones push) como registros estructurados que llevan el `trace_id` de la petición.                                 |
| **Trazas**    | Cada `POST /graphql` con sus pasos internos: conexión y consultas a PostgreSQL y llamadas HTTP a Cloudinary/Expo. Se excluyen `/health` para no llenar las trazas con los chequeos.                            |

- **Identificación del servicio:** `service.name = trazent-api`, `service.version` = commit desplegado
  (`RENDER_GIT_COMMIT`) y `deployment.environment` = entorno de .NET. Así se sabe qué versión generó cada dato.
- **Solo exporta en producción:** si no existe `OTEL_EXPORTER_OTLP_ENDPOINT` (local, CI, pruebas) no envía nada.
- **Endpoints de salud:** `/health`, `/health/ready` y `/version` (commit publicado; el CD lo usa para saber
  cuándo terminó el despliegue).

### 3.2 En Grafana Cloud y Render

1. Se creó el stack de Grafana Cloud `neatcat3123.grafana.net` (región prod-us-west-0).
2. En la tarjeta **OpenTelemetry → Configure** se generó un token de acceso.
3. En **Render → Environment** del servicio de la API se agregaron (sin subirlas a Git):
   `OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf`, `OTEL_EXPORTER_OTLP_ENDPOINT` (URL OTLP del stack),
   `OTEL_EXPORTER_OTLP_HEADERS` (autorización con el token) y `OTEL_METRIC_EXPORT_INTERVAL=30000` (cada 30 s).
4. Se redesplegó la API; desde ese momento los datos llegan solos a Grafana.

### 3.3 Tablero como código

El tablero **«Trazent – Monitoreo de la API»** (uid `trazent-monitoreo`) está versionado en
`docs/monitoreo/grafana-dashboard-trazent.json`. No guarda datos, solo las consultas. Para recrearlo:
Grafana → Dashboards → New → **Import** → pegar el JSON.

| Fila                   | Panel                                  | Consulta (resumida)                                                                 |
| ---------------------- | -------------------------------------- | ----------------------------------------------------------------------------------- |
| Resumen (método RED)   | Peticiones por minuto                  | `sum(rate(http_server_request_duration_seconds_count{job="trazent-api"}[5m])) * 60` |
|                        | % de errores (4xx + 5xx)               | errores / total con `http_response_status_code=~"4..\|5.."`                         |
|                        | Tiempo de respuesta p95                | `histogram_quantile(0.95, … _bucket …)`                                             |
|                        | Errores 5xx (última hora)              | `increase(…{http_response_status_code=~"5.."}[1h])`                                 |
| Métricas HTTP          | Peticiones por segundo, por código     | `sum by (http_response_status_code) (rate(…_count[5m]))`                            |
|                        | Tiempo de respuesta p50 / p95 / p99    | `histogram_quantile(0.50 / 0.95 / 0.99, …)`                                         |
| Base de datos (Npgsql) | Consultas por segundo                  | `rate(db_client_operation_duration_seconds_count[5m])`                              |
|                        | Duración de consultas p95              | `histogram_quantile(0.95, db_client_operation_duration_seconds_bucket…)`            |
|                        | Conexiones del pool (en uso / libres)  | `sum by (db_client_connection_state) (db_client_connection_count)`                  |
| Runtime de .NET        | Memoria del proceso                    | `dotnet_process_memory_working_set_bytes`                                           |
|                        | Recolecciones de basura por generación | `increase(dotnet_gc_collections_total[5m])`                                         |
|                        | Excepciones por tipo                   | `increase(dotnet_exceptions_total[5m])`                                             |
| Registros y trazas     | Registros recientes de la API (Loki)   | `{service_name="trazent-api"}`                                                      |
|                        | Trazas recientes (Tempo)               | búsqueda por servicio `trazent-api`; clic en el ID abre la cascada                  |

### 3.4 Monitoreo sintético (`.github/workflows/monitor.yml`)

Cada 30 minutos GitHub Actions llama a `/health`, `/health/ready` y, si existe la variable `WEB_URL`, al panel web.
Deja una tabla con el código HTTP y el tiempo de cada revisión en el resumen de la ejecución. Si alguna no responde
200, el job queda en rojo y se abre automáticamente un issue **«Incidente: producción no responde»**. En el plan
gratuito de Render estas visitas además evitan que la API se duerma.

## 4. Cómo se ve cada pilar en Grafana

### 4.1 Métricas (Prometheus) — Explore → origen _grafanacloud-…-prom_

```promql
# Total de peticiones por código desde el último arranque de la API (número exacto)
sum by (http_response_status_code) (http_server_request_duration_seconds_count{job="trazent-api"})

# Peticiones por segundo y tiempo de respuesta p95
sum(rate(http_server_request_duration_seconds_count{job="trazent-api"}[5m]))
histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket{job="trazent-api"}[5m])))
```

Nota: `increase()` y `rate()` son **estimaciones** (pueden dar decimales y no cuentan el primer valor); para un
número exacto se usa el contador directo.

### 4.2 Registros (Loki) — Explore → origen _grafanacloud-…-logs_

```logql
{service_name="trazent-api"}                                   # todos los registros de la API
{service_name="trazent-api"} | detected_level=~"warn|error"    # solo advertencias y errores
{service_name="trazent-api"} | trace_id="<id de una traza>"    # registros de una petición concreta
```

Cada registro trae `trace_id`, así que desde un registro se salta a su traza en Tempo y viceversa.

### 4.3 Trazas (Tempo) — Explore → origen _grafanacloud-…-traces_

```traceql
{ resource.service.name = "trazent-api" }                      # trazas recientes de la API
{ resource.service.name = "trazent-api" && duration > 500ms }  # solo las lentas
```

Al abrir una traza se ve la **cascada**: el `POST /graphql` arriba y debajo cada paso con su duración (abrir
conexión a PostgreSQL, cada consulta SQL, llamadas HTTP salientes).

### 4.4 Tres maneras de ver los datos

| Vista                                | Para qué                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------- |
| **Explore**                          | Escribir consultas libres (PromQL, LogQL, TraceQL) para investigar.       |
| **Dashboard** «Trazent – Monitoreo…» | Vista fija con los 14 paneles; se actualiza sola cada 30 s.               |
| **Application Observability**        | Vista automática de Grafana por servicio: tasa, errores, duración y mapa. |

## 5. Resultados medidos

**Prueba del 2 de diciembre de 2026** (API en Render, empresa `demo`):

- Se enviaron 60 peticiones controladas: el contador de peticiones pasó de **192 a 252** (exactamente +60).
- Desglose final por código: **200 = 219, 404 = 30, 400 = 3** (las 3 de 400 fueron peticiones sin `X-Company-Code`).
- Traza elegida `c0ffee00decafbad00000000000a2025`: `POST /graphql` **1062 ms**, de los cuales **930 ms** fueron
  abrir la conexión a Neon y **131 ms** la consulta `get_user_for_login`.
- p95 de las peticiones HTTP ≈ **71–72 ms**; errores 5xx = **0**.

**Hallazgos gracias al monitoreo:**

1. La latencia la domina **abrir la conexión con la base (Neon)** en el arranque en frío, no el código de la API.
2. Aparecen excepciones `IOException` en `dotnet_exceptions_total`, probablemente conexiones que el cliente cierra
   antes de terminar; no generan errores 5xx.

**Prueba del 6 de diciembre de 2026** (capturas de este archivo; horas de Hermosillo, UTC-7):

- A las 02:05 y 02:16 se enviaron 100 peticiones controladas a producción: 50 correctas (200), 25 sin
  `X-Company-Code` (400) y 25 a una ruta inexistente (404). Por eso el tablero marca **47.8 % de errores 4xx**:
  son errores provocados a propósito para comprobar que el monitoreo los detecta. Errores 5xx = **0**.
- El contador exacto después del reinicio de la API de las 01:41 quedó en **200 = 69, 404 = 33, 400 = 25**.
- **Traza `8358a761…` (01:54:45, inicio de sesión real):** 1.98 s en total, de los cuales **1.89 s** fueron
  `CONNECT trazent` (abrir la conexión con Neon) y solo **86.8 ms** la consulta `get_user_for_login`.
- **Traza `134389d3…` (01:41:51, primera petición después de reiniciar la API):** **5.99 s**, con 1.46 s de conexión
  a Neon y 105 ms de consulta; el resto es el arranque en frío de .NET.
- p50 ≈ **12.7 ms**: la mayoría de las peticiones son rápidas; los picos de p95/p99 (≈ 2.3 s) coinciden con las
  conexiones nuevas a la base.
- **Registros (Loki):** se ve el reinicio de la API (`Application started`, `Hosting environment: Production`) y tres
  advertencias reales: licencia de AutoMapper, llaves de protección de datos sin cifrar (`No XML encryptor
configured`) y `HTTP_PORTS` sobrescrito por Render. Cada registro trae su `TraceId`.

**Hallazgos confirmados:** el tiempo de respuesta lo domina **abrir la conexión con la base en Neon** (más del 90 %
en las peticiones lentas) y el **arranque en frío** de Render; el código de la API y las consultas SQL son rápidos
(< 110 ms). Mejoras posibles: mantener conexiones abiertas (pool mínimo) o un plan sin suspensión.

## 6. Capturas reales (6 de diciembre de 2026)

Carpeta: `docs/evidencias/capturas/monitoreo/`. Generadas con el renderizador de Grafana (PNG, tema claro). Los
paneles 03, 05, 06, 06b y 07 están en el tablero auxiliar **«Trazent – Evidencias para el documento»** (uid
`trazent-evidencias`), creado para mostrar en un tablero las vistas de Explore.

| Archivo                          | Pilar     | Qué muestra                                                                                           |
| -------------------------------- | --------- | ----------------------------------------------------------------------------------------------------- |
| `01-dashboard-completo.png`      | Los tres  | Tablero «Trazent – Monitoreo de la API» completo: RED, HTTP, PostgreSQL, runtime .NET, logs y trazas. |
| `02-dashboard-resumen.png`       | Métricas  | Fila de resumen: peticiones por minuto, % de errores, p95 y errores 5xx.                              |
| `03-metrica-por-codigo.png`      | Métricas  | Contador exacto de peticiones por código HTTP (200 / 404 / 400).                                      |
| `04-metrica-latencia.png`        | Métricas  | Tiempo de respuesta p50 / p95 / p99 en la última hora.                                                |
| `08-consultas-postgresql.png`    | Métricas  | Duración p95 de las consultas a PostgreSQL (Npgsql).                                                  |
| `09-excepciones-dotnet.png`      | Métricas  | Excepciones de .NET por tipo (IOException, etc.).                                                     |
| `05-registros-loki.png`          | Registros | Registros de la API en Loki con nivel, mensaje, `TraceId` y `SpanId`.                                 |
| `06-traza-cascada.png`           | Trazas    | Cascada de un inicio de sesión real: POST → CONNECT (1.89 s) → SELECT get_user_for_login (86.8 ms).   |
| `06b-traza-arranque-en-frio.png` | Trazas    | Primera petición después de reiniciar la API (5.99 s, arranque en frío).                              |
| `07-trazas-busqueda.png`         | Trazas    | Búsqueda TraceQL `{ resource.service.name = "trazent-api" }` con ID, hora, método y duración.         |

Pendiente de captura manual (requiere sesión de GitHub): resumen de una ejecución del workflow **Monitor** en la
pestaña Actions (tabla de tiempos de `/health` y `/health/ready`).
