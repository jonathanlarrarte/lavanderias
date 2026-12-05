# Arquitectura de producción — Plataforma SaaS de pagos QR para máquinas de entretenimiento

> Documento vivo. Última actualización: decisiones cerradas — Mercado Pago sin split, multi-empresa desde el día 1, escala de dispositivos aún desconocida, infraestructura sobre Hostinger Cloud VPS, monetización híbrida (hardware/licencia + suscripción). Stack de implementación cerrado (ver §3.1 y §13).

## 0. Resumen

Plataforma multi-tenant que permite a empresas registrar dispositivos IoT (Raspberry Pi Zero 2W) instalados en máquinas de entretenimiento (sillas de masaje, máquinas de garra, extensible a otras), cobrar por QR dinámico vía Mercado Pago (dinero directo a cada empresa, sin intermediación de la plataforma), activar la máquina automáticamente (por tiempo o por pulsos/intentos), y ofrecer estadísticas y una API pública completa.

**Modelo de negocio de la plataforma:** no se cobra comisión sobre las transacciones de las máquinas — el dinero del cliente final va 100% a la empresa. La plataforma monetiza aparte, por dispositivo, con un modelo híbrido (venta/alquiler de hardware + licencia de software recurrente). Esto implica **dos flujos de pago totalmente independientes** que conviene no mezclar nunca en el código ni en el modelo de datos.

Componentes principales:

1. **Firmware del dispositivo** (Python, Raspberry Pi OS Lite)
2. **Broker MQTT** (comunicación bidireccional en tiempo real device ↔ backend)
3. **Backend API** (FastAPI, multi-tenant, REST + webhooks)
4. **Base de datos** (PostgreSQL + TimescaleDB + Redis)
5. **Pagos del cliente final** (Mercado Pago OAuth por empresa, sin split)
6. **Billing de la plataforma hacia las empresas** (módulo propio, independiente)
7. **Panel administrador web** (React/Next.js)
8. **Observabilidad e infraestructura** (Docker Compose sobre Hostinger VPS, con camino de escalado)

---

## 1. Dispositivo — hardware y firmware

### 1.1 Hardware recomendado

| Componente | Recomendación | Motivo |
|---|---|---|
| SBC | Raspberry Pi Zero 2W | WiFi integrado, quad-core suficiente para QR + MQTT + GPIO |
| Pantalla | TFT SPI 2.4"-3.5" (ILI9341/ST7789) | Refresco instantáneo para countdown en vivo; e-paper solo si hay sol directo constante. **Hardware real confirmado:** clon de la LCDWIKI "2.4inch RPi Display For RPi 3A+" (SKU MPI2411, comprada como marca "SHCHV"), 240x320, ILI9341, touch XPT2046 (sin usar). Pinout DC/RST confirmado contra el módulo real (GPIO22/27, no la convención genérica GPIO24/25) — driver implementado y **confirmado funcionando end-to-end en la Pi física**, ver README |
| Actuación silla de masajes | Relé de estado sólido (SSR) en línea de alimentación/botón | Aislamiento galvánico, sin desgaste mecánico |
| Actuación garra | Opto-acoplador/relé simulando pulsos de "coin-in" | Compatible con protocolo estándar de aceptador de monedas, sin modificar electrónica interna |
| Conectividad de respaldo | Módem USB 4G/LTE (opcional) | Continuidad si el WiFi del local falla |
| Almacenamiento | microSD industrial (A2, endurance alta) + rootfs de solo lectura con overlay | Evita corrupción por cortes de energía |
| Fuente | 5V/3A regulada con protección contra picos | La máquina probablemente tiene ruido eléctrico (motores, solenoides) |
| Gabinete | IP54+ si es exterior, con tamper switch | Anti-vandalismo, detecta apertura |

### 1.2 Arquitectura del software del dispositivo

Proceso principal en Python organizado como una máquina de estados, corriendo como `systemd` service con `Restart=always`:

```
device-agent/
├── main.py                 # loop principal / máquina de estados
├── mqtt_client.py          # conexión MQTT con TLS + reconexión exponencial
├── display/
│   ├── driver.py           # abstracción de pantalla (luma.lcd o waveshare lib)
│   └── screens.py          # pantallas: idle, QR, countdown, error, offline, suspendido
├── actuators/
│   ├── relay.py            # control de relé (RPi.GPIO / gpiozero)
│   └── pulse_emitter.py    # emisión de pulsos para garra
├── local_store.py          # SQLite local: config cacheada, cola de eventos offline
├── config.py                # credenciales del dispositivo, endpoints
└── heartbeat.py             # publica estado cada 30s
```

**Máquina de estados de una sesión (en el dispositivo):**

```
IDLE  →  (siempre visible en pantalla, esperando)
   ↓ genera solicitud de sesión al backend (HTTP POST /sessions)
   ↓ recibe QR / checkout_url (checkout de Mercado Pago de LA EMPRESA dueña del dispositivo)
AWAITING_PAYMENT  → muestra QR en pantalla
   ↓ suscrito a topic MQTT sessions/{id}/status
PAID  → recibido vía MQTT (push desde backend tras confirmar webhook de MP)
   ↓ activa relé (tiempo) o emite pulsos (garra)
ACTIVE  → muestra countdown en pantalla, refresco cada 1s
COMPLETED → apaga relé, publica evento de uso, vuelve a IDLE
EXPIRED  → si no hay pago en N minutos (ej. 5 min), cancela sesión
SUSPENDIDO → licencia de la plataforma vencida (ver módulo de billing);
             no genera sesiones de cobro, muestra "servicio suspendido"
OFFLINE  → si se pierde conexión: sigue funcionando con última config,
           encola eventos en SQLite local, reintenta conexión con backoff
```

**Por qué MQTT y no solo HTTP polling:** la confirmación de pago necesita llegar al dispositivo en menos de 1-2 segundos para que la experiencia se sienta instantánea. Con MQTT el backend *empuja* el evento apenas procesa el webhook de Mercado Pago, en vez de que el dispositivo esté preguntando cada X segundos.

### 1.3 Generación del QR

- Librería `qrcode` (Python) o `segno` (más liviana).
- El QR codifica la `checkout_url` que devuelve Mercado Pago con la cuenta de **la empresa dueña del dispositivo** — el dispositivo no maneja lógica de pago propia, solo muestra y espera.
- Cada sesión genera un QR único, de un solo uso, con expiración (ej. 5 minutos).

---

## 2. Comunicación en tiempo real — MQTT en detalle

### 2.1 Broker

**EMQX** (recomendado) o **VerneMQ** — soportan clustering, autenticación por certificado, ACLs granulares y buena observabilidad. Empezar con Mosquitto es aceptable si el volumen inicial es bajo, pero EMQX da mejor tooling (dashboard, reglas) a medida que crece la flota — y como aún no sabés cuántos dispositivos vas a tener, conviene arrancar directo con EMQX para no migrar después.

### 2.2 Diseño de topics

```
empresas/{empresa_id}/dispositivos/{device_id}/heartbeat      (device → backend, retained, QoS 0)
empresas/{empresa_id}/dispositivos/{device_id}/status         (device → backend: idle/active/error/suspendido, retained)
empresas/{empresa_id}/dispositivos/{device_id}/commands       (backend → device: activar/desactivar/config, QoS 1)
empresas/{empresa_id}/dispositivos/{device_id}/sessions/{id}  (backend → device: confirmación de pago, QoS 1)
empresas/{empresa_id}/dispositivos/{device_id}/telemetry      (device → backend: uso real, errores)
empresas/{empresa_id}/dispositivos/{device_id}/license        (backend → device: activo/suspendido, retained)
```

Namespacing por `empresa_id` desde el topic mismo simplifica las ACLs multi-tenant.

### 2.3 Seguridad del broker

- **mTLS obligatorio**: certificado cliente único por dispositivo, emitido en el enrolamiento.
- **ACL por dispositivo**: el certificado de `device_123` solo puede publicar/suscribirse a topics bajo `empresas/{su_empresa}/dispositivos/device_123/*`.
- **Retained messages** en `status`, `heartbeat` y `license` — el backend siempre conoce el último estado sin esperar el próximo mensaje.
- **Last Will and Testament (LWT)**: si el dispositivo se cae abruptamente, el broker publica `status: offline` automáticamente — alimenta directo el dashboard de "dispositivos caídos".
- **Barrido de `offline` por timeout, además del LWT**: el LWT solo cubre una desconexión TCP detectada por el broker — no un proceso colgado con el socket todavía vivo. `mqtt-bridge` corre un barrido periódico que marca `offline` cualquier device sin heartbeat reciente (umbral configurable, default 3x el intervalo de heartbeat), como red de seguridad. **✅ implementado y probado** (`mqtt-bridge/app/offline_sweep.py`) — ver README.

---

## 3. Backend

### 3.1 Stack

- **Framework:** FastAPI — async nativo, OpenAPI/Swagger automático. Confirmado como mejor opción frente a Node/NestJS: el resto del ecosistema IoT (clientes MQTT, `qrcode`, SDKs de Mercado Pago) es más maduro en Python, y comparte lenguaje con el firmware del dispositivo (mismo equipo puede tocar ambos).
- **Gestor de paquetes/entornos:** **uv** (Astral) en vez de pip/poetry — resuelve e instala dependencias 10-100x más rápido, un solo binario, lockfile determinístico (`uv.lock`), y sirve para los 4 servicios Python del monorepo sin fricción.
- **Versión de Python:** 3.12+.
- **ORM y migraciones:** **SQLAlchemy 2.0 (async, driver `asyncpg`)** + **Alembic** para versionar el esquema. Se evita SQLModel: para el patrón de RLS multi-tenant conviene el control explícito que da SQLAlchemy puro sobre la sesión y las transacciones.
- **Validación/schemas:** Pydantic v2 (ya viene con FastAPI) + `pydantic-settings` para configuración tipada por variables de entorno.
- **Base de datos:** PostgreSQL 16, multi-tenant vía `empresa_id` en cada tabla + Row Level Security como capa extra de aislamiento. Extensión **TimescaleDB** habilitada desde el día 1 (ver §3.3.1) — evita sumar un motor de series de tiempo aparte para heartbeats/telemetría.
- **Cache/colas:** Redis (rate limiting, cache de sesiones cortas, broker de Celery).
- **Tareas asíncronas:** **Celery** (no Arq) — para los flujos que importan de verdad (webhooks de pago, ciclo de facturación) priorizá madurez: retries configurables, Flower como dashboard de monitoreo, y es el estándar de facto con más terreno probado en producción.
- **Cliente MQTT del backend:** servicio dedicado (`mqtt-bridge`) que traduce eventos del broker a llamadas internas del backend y viceversa. Librería `gmqtt` (async) o `paho-mqtt` (sync, en su propio hilo).
- **Logging:** `structlog` con salida JSON — se integra directo con Loki y permite adjuntar `empresa_id`/`device_id`/`session_id` como campos estructurados en cada log, clave para debuggear un dispositivo remoto específico.
- **Linting/formato/tipado:** **Ruff** (lint + format, reemplaza flake8+black+isort) y **mypy** (o `pyright`) en modo estricto para los módulos de pagos y billing — son los que menos margen de error toleran.
- **Testing:** `pytest` + `pytest-asyncio` + `testcontainers-python` (levanta Postgres/Redis reales en CI, no mocks) + `httpx.AsyncClient` para tests de integración de la API. Simulador MQTT propio (mencionado en §9) reutilizado como fixture de test.

### 3.2 Separación en servicios

```
┌───────────────────┐   ┌───────────────────┐   ┌────────────────────┐   ┌─────────────────────┐
│  api-core          │   │  mqtt-bridge      │   │  payments-worker    │   │  billing-worker      │
│  (FastAPI)          │   │  (consume/         │   │  (Celery)            │   │  (Celery, cron)       │
│  REST + Auth          │   │   publica MQTT)    │   │  webhooks de MP      │   │  facturación propia   │
│  multi-tenant           │   │                     │   │  del cliente final    │   │  hacia las empresas    │
└──────────┬───────────┘   └────────┬──────────┘   └────────┬────────────┘   └───────────┬──────────┘
           │                        │                        │                            │
           └──────────┬─────────────┴──────────┬─────────────┴──────────────┬─────────────┘
                       │                        │                            │
               ┌────────┼───────┐      ┌────────┼────────┐       ┌────────────┼──────────┐
               │  PostgreSQL     │      │     Redis         │       │  (mismo Postgres)      │
               │  + TimescaleDB   │      │                     │       │                          │
               └─────────────────┘      └─────────────────────┘       └──────────────────────────┘
```

- `api-core`: API pública y del panel admin (CRUD de empresas, dispositivos, planes, usuarios, estadísticas).
- `mqtt-bridge`: única conexión persistente al broker; publica comandos y consume heartbeats/telemetría.
- `payments-worker`: recibe webhooks de Mercado Pago **del cliente final** (dinero de la máquina), confirma la transacción, dispara la activación por MQTT. Un solo endpoint público recibe notificaciones de todas las empresas, identificadas por `external_reference`.
- `billing-worker`: proceso completamente aparte — corre el ciclo de facturación de la plataforma hacia las empresas (suscripción por dispositivo), genera facturas, suspende licencias vencidas. **Nunca toca el dinero de las transacciones de las máquinas.**

### 3.3 Multi-tenancy — modelo de datos

```sql
-- Empresas y usuarios
companies (
  id, nombre, nit,
  mp_access_token,      -- cifrado, cuenta MP de la empresa (cobros a clientes finales)
  mp_refresh_token,     -- cifrado
  mp_user_id,
  mp_connected_at,
  created_at
)

users (
  id, empresa_id FK, email, rol ENUM(super_admin, empresa_admin, operador), password_hash
)

-- Dispositivos y catálogo de precios (dinero del cliente final)
devices (
  id, empresa_id FK, tipo ENUM(masajes, garra, otro), ubicacion,
  cert_fingerprint, estado ENUM(idle, active, offline, maintenance, suspendido),
  ultimo_heartbeat_at
)

pricing_plans (
  id, device_id FK NULL,   -- NULL = plan aplicado a nivel de tipo de máquina
  nombre, modalidad ENUM(tiempo, intentos),
  valor,                    -- ej. 10 (minutos) o 5 (intentos)
  precio_centavos
)

sessions (
  id, device_id FK, pricing_plan_id FK, qr_token, checkout_url,
  estado ENUM(pendiente, pagado, expirado, activo, completado),
  creado_at, expira_at
)

transactions (
  id, session_id FK, monto, estado, referencia_externa, webhook_payload jsonb
  -- SIN comisión de plataforma: el 100% es de la empresa
)

usage_events (
  id, session_id FK, device_id FK, tipo ENUM(activacion, pulso, error),
  duracion_real_seg, pulsos_entregados, timestamp
)

webhooks_log (
  id, origen ENUM(mercadopago_cliente_final), payload_raw jsonb,
  firma_valida bool, procesado_at
)

-- ============================================
-- Billing de la PLATAFORMA hacia las empresas
-- (dinero completamente separado del anterior)
-- ============================================

subscription_plans (
  id, nombre, precio_mensual_centavos, incluye_soporte bool
)

company_subscriptions (
  id, empresa_id FK, plan_id FK,
  estado ENUM(activa, suspendida, cancelada),
  fecha_inicio, proximo_cobro_at
)

device_licenses (
  id, device_id FK, company_subscription_id FK,
  estado ENUM(activo, suspendido),
  fecha_alta, fecha_baja NULL
)

hardware_orders (
  id, empresa_id FK, device_id FK NULL,   -- venta o alquiler de un Pi físico
  tipo ENUM(venta, alquiler),
  monto_centavos, estado ENUM(pendiente, pagado, entregado)
)

platform_invoices (
  id, empresa_id FK, periodo, monto_centavos,
  estado ENUM(pendiente, pagada, vencida),
  metodo_cobro, referencia_pago
)
```

**Aislamiento:** filtro `empresa_id` en cada query del ORM/repositorio + **Row Level Security en Postgres** como segunda capa — protege incluso ante un bug en el código de aplicación. El backend setea `app.current_empresa_id` vía `set_config(..., is_local => true)` al abrir cada transacción, y cada tabla tiene una policy `USING (empresa_id = NULLIF(current_setting('app.current_empresa_id', true), '')::uuid OR current_setting('app.is_admin', true) = 'true')`.

**Dos roles de base de datos — no negociable.** Un role `SUPERUSER` de Postgres bypassea RLS *siempre*, sin importar `FORCE ROW LEVEL SECURITY` (confirmado implementando: con el rol `POSTGRES_USER` de la imagen oficial de Postgres, que es superuser, dos empresas distintas veían los devices de la otra pese a tener las policies bien definidas). Por eso hay **dos roles separados**:
- Un rol superuser/owner **solo para migraciones** (DDL: crear tablas, policies, grants).
- Un rol de runtime sin privilegios especiales (no superuser, no owner, sin `BYPASSRLS`) que es el único con el que corre `api-core`/los workers. Este es el que hace que RLS proteja de verdad.

Las únicas operaciones legítimamente cross-tenant (alta de empresa, emisión de la primera API key de una empresa nueva) usan un bypass explícito a nivel de sesión (`app.is_admin`), gateado por el código de aplicación (endpoint de super-admin) — nunca un privilegio permanente del rol de DB. Esto mantiene el bypass auditable y acotado, en vez de dar `BYPASSRLS` a un rol que también sirve tráfico normal.

#### 3.3.1 Series de tiempo con TimescaleDB

`usage_events` y (si se decide persistir cada heartbeat en vez de solo el último vía retained MQTT) una tabla `device_heartbeats` son, por naturaleza, datos de series de tiempo de alto volumen de escritura. En vez de sumar InfluxDB u otro motor aparte, se habilita la extensión `timescaledb` sobre el mismo Postgres:

- `usage_events` y `device_heartbeats` se convierten en **hypertables** particionadas automáticamente por tiempo.
- **Continuous aggregates** (`device_uptime_daily`, `revenue_by_hour`, etc.) precalculan las estadísticas que pide el panel admin (`GET /companies/{id}/analytics`), evitando escanear la tabla cruda en cada request.
- Se mantiene una sola tecnología de base de datos para todo el sistema (transaccional + series de tiempo), un solo backup, un solo punto de operación.
- **Limitación real encontrada al implementar (confirmado en TimescaleDB 2.16 / Postgres 16):** la compresión nativa de TimescaleDB **no es compatible con Row Level Security** en la misma hypertable (`compression cannot be used on table with row security`). Como RLS es un requisito de seguridad no negociable (§10), `usage_events` queda **sin compresión automática** por ahora. Si el volumen de escritura lo justifica más adelante, la alternativa es mover chunks viejos a una tabla de agregados/rollup separada (sin RLS, ya que solo contendría datos agregados no sensibles) en vez de comprimir la tabla cruda.

### 3.4 API pública

- Versionada desde el inicio: `/api/v1/...`
- Documentación OpenAPI autogenerada por FastAPI (`/docs`, protegida) y spec descargable para integraciones de empresas grandes.
- Autenticación: API keys por empresa (integraciones server-to-server) + JWT (panel web de usuarios).
- Rate limiting por API key (Redis + `slowapi`).
- Endpoints núcleo:
  - `POST /devices/{id}/enroll`
  - `GET /devices`, `GET /devices/{id}/stats`
  - `POST /pricing-plans`
  - `POST /sessions` (usado por el dispositivo para iniciar un cobro)
  - `GET /sessions/{id}` (polling de respaldo si MQTT falla)
  - `POST /webhooks/mercadopago` (público, verificado por firma `x-signature`)
  - `GET /companies/{id}/analytics?from=&to=&group_by=` — versión completa con continuous aggregates, todavía no construida. **✅ Implementado un subconjunto real y honesto mientras tanto**: `GET /companies/{id}/stats` (sesiones por dispositivo y por estado, online/offline — sin ingresos ni tasa de conversión a pago, porque ninguna sesión llega a `pagado` en la DB todavía sin `payments-worker`; agregarla ahora sería un 0% permanente, no un dato real).
  - `POST /companies/{id}/mp/connect` — inicia OAuth Connect de Mercado Pago
  - `GET /companies/{id}/billing/invoices`, `POST /companies/{id}/billing/pay`

---

## 4. Pagos del cliente final — Mercado Pago sin split

Sin comisión de plataforma, la integración es la estándar de **Checkout Pro**, sin necesitar aprobación de "Marketplace":

1. **Onboarding:** la empresa conecta su cuenta vía OAuth Connect (`auth.mercadopago.com/authorization?...`) — el backend recibe `access_token` + `refresh_token` **de esa empresa** y los guarda cifrados en `companies`.
2. **Al crear la sesión:** el backend usa el `access_token` de la empresa para generar una preferencia de pago — **sin** `application_fee` ni `collector_id` especial. El 100% del dinero es de la empresa.
3. **Webhook:** MP notifica a un único endpoint (`/webhooks/mercadopago`) de la plataforma. Se identifica la empresa/sesión por el `external_reference` (tu `session_id` interno) seteado al crear la preferencia. Se verifica firma antes de procesar.
4. `payments-worker` confirma la transacción — publica en MQTT `sessions/{id}: paid` — el dispositivo activa la máquina.
5. **Refresh de tokens:** job diario revisa `mp_refresh_token` próximos a vencer y los renueva vía la API OAuth de MP.
6. **Idempotencia:** clave única en `referencia_externa`, así un webhook duplicado no procesa la transacción dos veces.
7. **Conciliación:** job diario que compara transacciones locales vs. reportes de MP por API, por si algún webhook no llegó.

**Reglas duras:**
- El dispositivo nunca ve datos de tarjeta — todo vía checkout hosteado de MP (fuera de scope PCI-DSS).
- La activación de la máquina depende exclusivamente de la confirmación server-to-server, nunca de que el dispositivo "confíe" en el usuario.

**Ambientes (prueba/producción):** cada empresa tiene un campo `ambiente` (`companies.ambiente`, default `prueba`) — pensado para elegir credenciales de MP de sandbox vs. producción por empresa en el punto 1 (Onboarding) una vez que exista OAuth Connect. **✅ Implementado el campo y el toggle** (panel + `PATCH /companies/{id}/ambiente`); hoy, sin OAuth Connect todavía, solo determina cómo se marca el `checkout_url` mock de `POST /sessions` — ver README.

---

## 5. Billing de la plataforma hacia las empresas (modelo híbrido)

Este es tu ingreso real, **completamente desacoplado** del dinero de Mercado Pago del punto anterior.

**Componentes del modelo híbrido:**
- `hardware_orders`: venta o alquiler del dispositivo físico — cobro puntual (o cuota si es alquiler financiado).
- `company_subscriptions` + `device_licenses`: cuota mensual recurrente por dispositivo activo — el corazón del ingreso SaaS.

**Cómo cobrás vos a las empresas:** tu propia cuenta de Mercado Pago (o Stripe si facturás en USD fuera de Colombia) usando **`Preapproval`** (suscripciones recurrentes de MP) — un flujo de pago totalmente distinto e independiente del que usan los clientes finales en las máquinas. No comparte tokens, no comparte webhooks, no comparte tablas de transacciones.

**Ciclo de facturación (`billing-worker`, cron diario):**
1. Genera `platform_invoices` según `proximo_cobro_at` de cada `company_subscription`.
2. Si el cobro automático (Preapproval) falla o la empresa paga manual y no lo hace, la factura queda `vencida`.
3. Si una empresa acumula facturación vencida más de N días → `device_licenses.estado = suspendido` para todos sus dispositivos.
4. Publica en MQTT `license: suspendido` por cada dispositivo afectado.
5. El dispositivo, aunque tenga energía, deja de generar sesiones de cobro (pantalla: "servicio suspendido, contacte al operador") hasta regularizar el pago.
6. Al pagar, se revierte automáticamente: `activo` de nuevo → MQTT `license: activo` → el dispositivo vuelve a IDLE normal.

**Por qué mantener esto separado del pago del cliente final (no solo por prolijidad):**
- Podés cambiar tus precios, dar descuentos por volumen, ofrecer planes anuales, sin tocar el flujo de cobro en las máquinas.
- Nunca hay ambigüedad de "de quién es esta plata" — ni ante una auditoría, ni ante un bug.
- Si un día decidís sí cobrar comisión a algunas empresas grandes, se agrega como un tercer flujo sin romper los otros dos.

---

## 6. Enrolamiento seguro de dispositivos

1. Primer boot: el Pi genera un ID basado en el serial de CPU y un par de claves.
2. Muestra en pantalla un **código de emparejamiento corto** (6 dígitos) — no el QR de pago.
3. El admin de la empresa, desde el panel, hace clic en "Agregar dispositivo" e ingresa el código.
4. El backend genera y firma un **certificado cliente X.509** (CA propia de la plataforma) y se lo entrega vía un canal autenticado de una sola vez.
5. El dispositivo guarda el certificado localmente (partición protegida) y se autentica con mTLS para MQTT y HTTPS.
6. Al enrolar, el backend también crea automáticamente el registro en `device_licenses` (según el plan de suscripción contratado por la empresa) — el dispositivo queda operativo solo si la licencia está `activa`.
7. Certificados con expiración y renovación automática (antes de vencer, vía endpoint autenticado con el certificado actual).

**✅ Implementado y probado end-to-end (puntos 1-6; el 7 — renovación automática — todavía no).** Diferencias respecto al diseño original: el ID del dispositivo no se basa en el serial de CPU (todavía no hay Pi física) sino en un UUID generado y persistido localmente la primera vez; y el "clic en Agregar dispositivo" del admin es, en la práctica, el formulario de "Vincular el dispositivo" en `/companies/{id}` del panel. Ver README (sección `mqtt-bridge + device-agent`) para el detalle de implementación y cómo probarlo.

---

## 7. Panel administrador (React/Next.js)

- **Roles:** super-admin (vos) → admin de empresa → operador de campo (solo dispositivos asignados, sin acceso a precios).
- **Vistas núcleo:**
  - Dashboard de ingresos de la empresa (transacciones de sus máquinas) — separado del panel de "mi facturación con la plataforma".
  - Gestión de dispositivos: estado en vivo (WebSocket alimentado por MQTT), historial de uso.
  - Configuración de planes de precio (tiempo/intentos) por dispositivo o por tipo.
  - **Conectar Mercado Pago** (OAuth) — visible y gestionable por el admin de empresa.
  - **Mi suscripción / facturación con la plataforma** — solo visible para el admin de empresa, muestra `platform_invoices`, estado de `device_licenses`.
  - Panel super-admin: gestión de `subscription_plans`, `hardware_orders`, cobros pendientes de todas las empresas, dispositivos suspendidos por falta de pago.
  - Reportes exportables (CSV/Excel).
  - Alertas configurables (dispositivo offline > X min, licencia por vencer, tasa de conversión QR→pago baja).
- **Tiempo real:** WebSocket del backend hacia el panel (nunca MQTT directo al navegador) — `mqtt-bridge` retransmite eventos relevantes por empresa.
- **Stack:** Next.js (App Router) + TypeScript + TanStack Query (cache/estado del servidor) + shadcn/ui + Tailwind — combinación estándar actual, buen soporte de SSR para el dashboard y componentes accesibles ya resueltos.

---

## 8. Infraestructura — Hostinger Cloud VPS

Como aún no se conoce la escala final, se arranca con **Docker Compose sobre un solo VPS**, diseñado para separar piezas después sin reescribir nada.

**Setup recomendado:**
- **Plan:** KVM 4 u 8 (4-8 vCPU, 16-32GB RAM) — margen cómodo para Postgres + Redis + EMQX + varios contenedores de la API juntos. Escala vertical simple en Hostinger (redimensionar el VPS) antes de pensar en escalar horizontal.
- **Reverse proxy con TLS automático:** Traefik o Caddy — certificados Let's Encrypt para API, panel admin y broker MQTT (WSS), sin gestión manual.
- **docker-compose.yml (servicios separados, aunque compartan VPS):**

```yaml
services:
  postgres:      # Postgres 16 + extensión TimescaleDB, con RLS habilitado
  redis:
  emqx:          # broker MQTT, TLS + ACL por certificado
  api-core:      # FastAPI, 2-3 réplicas detrás de Traefik
  mqtt-bridge:   # 1 réplica — conexión persistente al broker
  payments-worker:   # Celery, procesa webhooks del cliente final
  billing-worker:    # Celery beat, ciclo de facturación de la plataforma
  panel-admin:   # build estático Next.js, servido por Traefik
  traefik:       # reverse proxy + TLS automático
```

- **Backups:** snapshots del VPS de Hostinger **+** `pg_dump` diario a storage externo S3-compatible (Backblaze B2 o el Object Storage de Hostinger) — nunca depender solo del snapshot del mismo VPS donde corre la base de datos.
- **Camino de escalado cuando crezca la flota:**
  1. Mover Postgres a un VPS/servicio dedicado (o managed Postgres con soporte Timescale, ej. Timescale Cloud) cuando el volumen de escritura lo justifique.
  2. Sacar el broker MQTT a su propio VPS cuando haya cientos de dispositivos conectados simultáneos.
  3. Agregar un segundo VPS con load balancer para `api-core` si un solo nodo no alcanza — recién ahí evaluar Kubernetes.
- El diseño con MQTT + certificados + Postgres con RLS escala igual de bien con 10 que con 10,000 dispositivos — lo que cambia es el tamaño del VPS y el número de réplicas, no la arquitectura.

---

## 9. Observabilidad y DevOps

- **Métricas:** Prometheus + Grafana — negocio (transacciones/hora, ingresos, licencias activas) y técnicas (latencia API, mensajes MQTT/seg, dispositivos conectados).
- **Logs centralizados:** Loki (liviano, buena opción para un solo VPS) — clave para debuggear dispositivos remotos, alimentado por `structlog` en JSON desde los 4 servicios Python.
- **Trazas:** OpenTelemetry SDK en `api-core` y `payments-worker` desde el inicio (aunque el backend de traces se sume después) — evita reinstrumentar el código cuando el flujo webhook→MQTT→dispositivo empiece a fallar en producción y haga falta correlacionar.
- **Alerting:** Alertmanager → Slack/email — dispositivo offline, caída de tasa de pagos exitosos, licencia por vencer.
- **CI/CD:** GitHub Actions — `uv sync` + Ruff + mypy + pytest → build de imágenes Docker → deploy a staging → tests de integración (incluyendo un simulador de dispositivo MQTT para pruebas end-to-end sin hardware real) → deploy al VPS de producción.
- **OTA de firmware:** mecanismo propio simple — el dispositivo consulta versión disponible vía MQTT/HTTP, descarga y aplica con rollback automático si falla el health-check post-actualización. `mender.io` es una alternativa si se prefiere no construirlo a mano.

---

## 10. Checklist de seguridad

- [ ] mTLS en MQTT y HTTPS/TLS 1.2+ en toda comunicación
- [x] Row Level Security en Postgres por `empresa_id` — implementado y verificado con dos empresas de prueba (§3.3)
- [x] La app en runtime corre con un rol de DB SIN `BYPASSRLS` y sin ser owner de las tablas (rol separado del que corre migraciones) — un superuser bypassea RLS sin importar `FORCE ROW LEVEL SECURITY`
- [ ] Rootfs de solo lectura en los Pi (overlay para escritura temporal)
- [ ] Verificación de firma `x-signature` en todos los webhooks de Mercado Pago
- [ ] Rate limiting por API key y por IP
- [ ] `mp_access_token`/`mp_refresh_token` cifrados en reposo, nunca en logs
- [ ] Secrets (DB, claves) fuera del repo — `.env` no versionado + `docker compose --env-file` en el VPS; si el equipo crece, migrar a un vault gestionado (Infisical/Vault)
- [ ] Auditoría inmutable de acciones administrativas (cambio de precio, suspensión manual)
- [ ] Tamper switch físico en el gabinete — alerta si se abre sin autorización
- [ ] Separación estricta a nivel de código entre el módulo de pagos del cliente final y el de billing de la plataforma (ni una función ni una tabla compartida)

---

## 11. Fases de implementación

1. **Fundación:** Docker Compose en el VPS de Hostinger (Postgres + TimescaleDB + RLS, Redis, EMQX con TLS), CA propia para certificados, esqueleto de `api-core` con multi-tenancy desde el día uno.
2. **Dispositivo:** firmware completo con máquina de estados, pantalla, relé/pulsos, enrolamiento con certificados.
3. **Pagos del cliente final:** OAuth Connect de Mercado Pago por empresa, checkout sin split, webhooks, conciliación, idempotencia.
4. **Billing de la plataforma:** planes de suscripción, `device_licenses`, ciclo de facturación, suspensión automática.
5. **Panel admin:** CRUD completo + tiempo real vía WebSocket + estadísticas + vista de facturación (ambos flujos, claramente separados en la UI).
6. **API pública + docs**, rate limiting, API keys.
7. **Observabilidad, alerting, OTA de firmware**, hardening de seguridad, pruebas de carga.
8. **Piloto con 5-10 dispositivos reales** antes de escalar la flota — para validar conciliación de pagos y resiliencia offline en campo real.

---

## 12. Próximos pasos a nivel de código

Con la arquitectura cerrada, el orden sugerido para bajar a implementación:

1. `docker-compose.yml` base (Postgres+TimescaleDB, Redis, EMQX, Traefik) + esquema SQL inicial con RLS. **✅ hecho.**
2. `api-core`: multi-tenancy, auth JWT + API keys, alta de empresas/devices. **✅ hecho** (falta OAuth Connect de MP).
3. `mqtt-bridge` + `device-agent` en modo consola (sin hardware): máquina de estados completa, LWT, heartbeat, countdown, comandos, licencia. **✅ hecho y probado end-to-end**, incluyendo desconexión abrupta (`docker kill`) para validar el LWT real. Ver README para cómo correrlo.
4. `POST /sessions` + `GET /sessions/{id}` + `pricing-plans` (con UI de administración en panel-admin, por dispositivo). **✅ hecho y probado end-to-end**: crear sesión ya dispara el QR real en el dispositivo vía `mqtt:outbound` → `mqtt-bridge` → MQTT, sin publicar nada a mano. `checkout_url` apunta a `checkout-web` (servicio propio, punto 10) — real, no mock.
5. Integración con la pasarela de pago real — **pivotado de Mercado Pago a Efí Pay** (credenciales de pruebas pendientes de recibir). El resto del diseño de esta sección (checkout hosteado, webhooks, conciliación) se escribió pensando en el modelo de Mercado Pago (OAuth Connect por empresa) — falta revisar si Efí Pay sigue el mismo modelo o necesita uno distinto una vez que lleguen las credenciales y su documentación.
6. `payments-worker`: webhook de la pasarela + conciliación — bloqueado por el punto 5. Cuando exista, reemplaza el pago mock de `POST /checkout/{qr_token}/pay` (punto 10), publicando al mismo canal `mqtt:outbound` que ya usa `POST /sessions` (no un flujo aparte).
7. `billing-worker`: ciclo de suscripciones y suspensión. **✅ hecho y probado end-to-end**: plan → suscripción → factura → vencida (grace period configurable) → suspensión real de `device_licenses` (bloquea `POST /sessions` con 403, el dispositivo lo muestra solo por MQTT) → pago → reactivación inmediata. Falta únicamente la integración con Preapproval de MP para cobrar sola en vez de que un humano marque "pagada" — bloqueada por la misma cuenta developer del punto 5.
8. CA propia + enrolamiento de certificados por dispositivo. **✅ hecho y probado end-to-end**: CA propia autofirmada (`api-core/app/ca.py`, clave privada en un volumen Docker aparte, nunca en el repo), `device-agent` genera su keypair localmente y pide un CSR firmado mostrando un código de emparejamiento de 6 dígitos en pantalla, el panel (o la API) lo vincula a una empresa y le emite el certificado, y el dispositivo se conecta a EMQX por **mTLS real** (listener `ssl:default`, `verify_peer` + `fail_if_no_peer_cert`, mismo `ca-cert.pem` para verificar ambos lados) — confirmado con la API de clientes de EMQX (`listener: ssl:default`, `cn` = `device_id`) y heartbeats llegando de verdad a Postgres por esa conexión. El modo manual (`EMPRESA_ID`/`DEVICE_ID` por variable de entorno, MQTT plano) se mantiene como atajo para pruebas rápidas sin esperar al hardware. Falta: ACL por certificado en EMQX (hoy la autenticación mTLS es real pero cualquier cert válido puede tocar cualquier topic) y renovación automática antes de vencer (punto 7 de la sección 6 — certs hoy son de 1 año, sin renovación).
9. Firmware real en la Pi: reemplazar `device-agent/app/display.py` y `actuators.py` (imprimían a consola) por los drivers de pantalla SPI y GPIO. **✅ Confirmado funcionando end-to-end en la Pi física real** — pantalla, actuadores (`gpiozero`), enrolamiento con certificado y MQTT/mTLS, todo junto: llega a "idle" mostrando "acercate para empezar" y el panel-admin ve el estado en vivo. El resto del código (máquina de estados, cliente MQTT) no necesitó cambios, como estaba previsto. Las causas reales detrás de los problemas encontrados (pantalla en blanco por un conflicto de pin GPIO, doble instancia del proceso, firewall de dos capas en el VPS, SAN faltante en el cert TLS de EMQX) están documentadas en detalle en el README, sección "Lecciones de la implementación".
10. `checkout-web`: la página que ve el cliente final al escanear el QR con el celular — servicio Next.js propio, sin login (el `qr_token` es la autorización). **✅ hecho y probado end-to-end** (con `curl` + una sesión insertada a mano, sin esperar hardware): `GET/POST /api/v1/checkout/{qr_token}` muestra precio/modalidad/countdown reales y confirma el pago — el pago en sí sigue siendo un mock explícito (crea la `Transaction`, dispara el mismo push MQTT que un pago real) hasta que exista la integración con Efí Pay del punto 5. Ver README para el detalle.
10. Panel admin (React/Next.js) consumiendo la API. **✅ hecho** para lo que ya existe (login, dashboard, empresas, dispositivos, flujo de conexión) — falta la vista de facturación/suscripción (el backend ya está completo) y el tiempo real por WebSocket.

Mientras se espera el hardware y la cuenta de MP, lo que queda sin bloqueo externo es: ACL por certificado en EMQX (punto 8), tiempo real por WebSocket en el panel, y más roles de usuario (`empresa_admin`/`operador`).

---

## 13. Decisiones de stack (resumen)

| Área | Elección | Alternativa descartada | Motivo |
|---|---|---|---|
| Backend framework | FastAPI (Python 3.12+) | NestJS/TypeScript | Ecosistema IoT/MQTT más maduro en Python, comparte lenguaje con el firmware |
| Gestor de paquetes | uv | pip/Poetry | Mucho más rápido, un solo binario, lockfile determinístico |
| ORM/migraciones | SQLAlchemy 2.0 async + Alembic | SQLModel, Django ORM | Control explícito de sesión/transacción necesario para RLS multi-tenant |
| Base de datos | PostgreSQL 16 + TimescaleDB | Postgres + InfluxDB aparte | Una sola tecnología de datos para transaccional y series de tiempo |
| Cola de tareas | Celery + Redis | Arq | Madurez, retries, Flower como dashboard — crítico porque procesa pagos |
| Broker MQTT | EMQX | Mosquitto, VerneMQ | Mejor tooling/dashboard a medida que crece la flota, sin saber la escala final |
| Logging | structlog (JSON) → Loki | logging estándar | Campos estructurados (`empresa_id`, `device_id`) buscables en Loki |
| Lint/tipado | Ruff + mypy | flake8+black+isort | Un solo binario reemplaza tres herramientas, mucho más rápido |
| Frontend panel | Next.js + TanStack Query + shadcn/ui | CRA, Remix | Estándar actual, buen SSR, componentes accesibles ya resueltos |
| Reverse proxy | Traefik | Nginx manual | TLS automático vía Let's Encrypt sin gestión manual de certificados |
