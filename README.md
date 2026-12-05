# Plataforma SaaS de pagos QR — repo base

Repo: [github.com/jonathanlarrarte/redemption-QR](https://github.com/jonathanlarrarte/redemption-QR) (privado). Ver [`docs/arquitectura-plataforma-pagos-qr.md`](docs/arquitectura-plataforma-pagos-qr.md) para el diseño completo. Este README es solo la guía para levantar lo que ya existe.

## Estado actual

Mientras se espera la SD card del Pi Zero 2W, el foco es todo lo que **no** depende del hardware físico (§12 del doc):

| Pieza | Estado |
|---|---|
| `docker-compose.yml` (Postgres+TimescaleDB, Redis, EMQX) | ✅ levantado y probado |
| Esquema de base de datos + RLS (Alembic) | ✅ migrado y probado — aislamiento multi-tenant verificado extremo a extremo |
| `api-core`: multi-tenancy, auth JWT (super-admin) + API key (empresas), alta de `companies`/`api_keys`, CRUD de `devices` | ✅ funcional, probado con `curl` |
| `mqtt-bridge`: heartbeat/status/telemetry → Postgres, canal Redis → MQTT para comandos/sesiones/licencia, barrido de `offline` por timeout | ✅ funcional, probado end-to-end con `device-agent` |
| `device-agent`: máquina de estados completa, LWT, countdown, modalidad tiempo/intentos, comandos, licencia | ✅ funcional en modo consola (perfil `simulador`) — probado con `docker kill` para verificar LWT real |
| `POST /sessions` + `GET /sessions/{id}` + `pricing-plans` (con UI en panel-admin) | ✅ funcional end-to-end — el QR llega solo al device por MQTT, `checkout_url` apunta a `checkout-web` (real, no mock), expiración perezosa probada |
| `checkout-web` — página que ve el cliente final al escanear el QR | ✅ funcional end-to-end con Efí Pay real (pagos de prueba reales confirmados, incluido pulso real del relé) — checkout hosteado; el webhook de Efí Pay nunca llegó a dispararse ni una vez (`webhooks_log` en cero, confirmado con datos reales), así que la confirmación depende de `payments-worker` (ver fila propia) o, mientras la pestaña siga abierta, del polling de `GET /checkout/{qr_token}` |
| Portal self-service por empresa (`/mi-empresa`) + Lab de super-admin (`/lab`) | ✅ funcional end-to-end, probado con `curl` — cada empresa da de alta sus propios dispositivos y planes de precio (con límite real por plan, `max_devices`), aislado por RLS; Lab dispara sesiones de cobro reales contra un dispositivo de prueba fijo sin necesitar una API key |
| `billing-worker`: subscription-plans, suscripción por empresa, facturas, suspensión/reactivación de licencia | ✅ funcional end-to-end — probado con suspensión real (bloquea `POST /sessions` con 403, pantalla del device lo muestra sola) y reactivación inmediata al pagar |
| `payments-worker`: reconciliación de pagos de Efí Pay | ✅ funcional end-to-end — Celery beat cada 30s revisa sesiones `pendiente`/`expirado` con pago iniciado contra la API real de Efí Pay (no depende del webhook, que nunca se disparó — ver fila de `checkout-web`), confirma, crea la `Transaction` y publica el pulso al dispositivo. Encontrado real: dos pagos de prueba aprobados de verdad en Efí Pay que nunca le habían llegado al dispositivo por esto mismo — resuelto con esta tarea, confirmado viendo el device pasar a `active` en vivo |
| CA propia + enrolamiento de certificados (§6) | ✅ funcional end-to-end — CA propia (`app/ca.py`), `device-agent` genera su keypair, muestra el código de emparejamiento, el panel lo vincula (`POST /companies/{id}/enrollments/link`), y el device se conecta por **mTLS real** contra EMQX (verificado con la API de clientes de EMQX: `listener: ssl:default`, `cn` = `device_id`) |
| Firmware real en la Pi (GPIO, pantalla SPI, `qrcode`) | ✅ confirmado end-to-end en la Pi física: pantalla, actuadores, wifi portal, enrolamiento con certificado y MQTT/mTLS funcionando juntos — llega a "idle" mostrando "acercate para empezar" y el panel-admin ve el estado. Ver "Lecciones" para las causas reales encontradas (conflicto de pin GPIO, doble instancia del proceso, firewall de dos capas, SAN del cert de EMQX) |
| Panel admin (Next.js): login por rol (super_admin vs. empresa_admin/operador), Dashboard, Dispositivos (global), Empresas & Licencias, flujo de conexión de 3 pasos, suscripción y facturación, actividad, Lab, portal self-service de empresa, Documentación técnica | ✅ funcional — rediseño glassmorphism/nebula (importado de un mockup de Claude Design, con datos 100% reales), validado contra el server |
| Offline por timeout + estadísticas de sesiones por dispositivo | ✅ funcional — `mqtt-bridge` marca `offline` con un barrido periódico (más allá del LWT), y `GET /companies/{id}/stats` expone sesiones reales por dispositivo/estado. Sin ingresos ni conversión a pago todavía (bloqueado por MP, igual que el resto) |
| Ambientes de empresa (prueba/producción) | ✅ funcional end-to-end — cada empresa tiene un `ambiente` (`companies.ambiente`, default `prueba`), toggleable desde el panel (`PATCH /companies/{id}/ambiente`); pensado para elegir credenciales de pasarela test/live por empresa cuando exista la integración real (Efí Pay) — hoy el campo está listo pero todavía no lo usa nada |

## El servidor

Todo esto corre en un VPS de **Contabo** (no el de Hostinger del doc original — se puede migrar más adelante, la arquitectura con Docker Compose no ata a un proveedor). Es un servidor real, no un entorno descartable.

**Firewall (`ufw`) activo** — política por defecto `deny incoming`. Solo están abiertos al mundo:
- `22/tcp` (SSH)
- `8000/tcp` (`api-core`, temporal — sin TLS todavía)
- `3000/tcp` (`panel-admin`, temporal — sin TLS todavía)

Todo lo demás (Postgres `5432`, EMQX `1883`/`8883`/`18083`, Redis `6379`) solo es alcanzable desde dentro del propio servidor — que es como los contenedores se hablan entre sí igual, vía la red interna de Docker. Si en algún momento hace falta abrir un puerto nuevo: `ufw allow <puerto>/tcp comment '<motivo>'`.

Las contraseñas de Postgres/`app_service`/EMQX ya NO son las de desarrollo (`changeme-local-only`) — se rotaron y viven solo en `.env` (no versionado). Si reconstruís el volumen de Postgres desde cero, quedan definidas por lo que tenga `.env` en ese momento.

**Pendiente para cuando haya dominio real:** Traefik + Let's Encrypt (§8 del doc) para servir `api-core` con TLS en 443 y sacar el 8000 sin cifrar de circulación.

## Levantar el entorno local

Requisitos: Docker + Docker Compose (`docker compose version` ≥ v2), [`uv`](https://docs.astral.sh/uv/).

```bash
cp .env.example .env
# generar un secret real:
python3 -c "import secrets; print(secrets.token_hex(32))"
# pegarlo en API_SECRET_KEY dentro de .env (también sirve como X-Admin-Secret, ver abajo)

docker compose up -d postgres redis emqx
# infra/postgres/init/01-app-role.sh corre solo la primera vez que se crea el volumen:
# crea el rol app_service (sin privilegios especiales) que usa la app en runtime.

docker compose run --rm api-core uv run alembic upgrade head   # crea el esquema + RLS + grants

docker compose up -d
```

- API: http://localhost:8000/docs (Swagger)
- **Panel admin: http://localhost:3000** (o `http://<ip-del-server>:3000` desde otra máquina — ver sección propia más abajo)
- Dashboard EMQX: http://localhost:18083 (user/pass en `.env`)
- Postgres: `localhost:5432`

### Dos roles de base de datos — importante

Postgres tiene **dos roles separados** (ver §10 del doc y los comentarios en `alembic/versions/0001_initial_schema.py`):

- `POSTGRES_USER` (`plataforma`): **superuser**, lo crea la imagen oficial de Postgres. Se usa **solo** para migraciones (`MIGRATIONS_DATABASE_URL`). Un superuser bypassea Row Level Security siempre, así que la app **nunca** debe conectarse con este rol.
- `APP_DB_USER` (`app_service`): rol normal, sin `BYPASSRLS`, no owner de las tablas. Es el que usa `api-core`/los workers en runtime (`DATABASE_URL`), y el único con el que las policies de RLS aplican de verdad.

Si algún día ves que una empresa puede ver datos de otra, lo primero a revisar es si algo se conectó con `plataforma` en vez de `app_service`.

### Auth — dos mecanismos distintos, a propósito

- **JWT** (`Authorization: Bearer <token>`): usuarios humanos (`users`), para el panel admin. Hoy solo existe el rol `super_admin`; `empresa_admin`/`operador` quedan para cuando exista el panel.
- **API key** (`X-API-Key`): integraciones server-to-server por empresa (lo que usa el dispositivo/firmware).

El primer `super_admin` se crea una única vez con `POST /auth/bootstrap-superadmin`, gateado por `X-Admin-Secret` (= `API_SECRET_KEY`). Ese endpoint se **autodesactiva** apenas existe un `super_admin` (devuelve 409) — el secret compartido queda inútil después, todo lo demás se hace logueado.

### Probar el flujo completo con curl

```bash
source .env  # trae API_SECRET_KEY

# 1. Crear el super_admin (una sola vez, en toda la vida del deploy)
curl -s -X POST http://localhost:8000/api/v1/auth/bootstrap-superadmin \
  -H "X-Admin-Secret: $API_SECRET_KEY" -H "Content-Type: application/json" \
  -d '{"email":"admin@plataforma.dev","password":"algo-fuerte"}'
# -> {"access_token": "...", "token_type": "bearer"}

# En adelante, loguearse normalmente:
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@plataforma.dev","password":"algo-fuerte"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# 2. Alta de empresa (requiere JWT de super_admin)
curl -s -X POST http://localhost:8000/api/v1/companies \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"nombre":"Empresa Demo","nit":"900123456-1"}'
# -> {"id": "...", ...}

# 3. Emitir una API key para esa empresa (guardar el campo "api_key": solo se muestra esta vez)
curl -s -X POST http://localhost:8000/api/v1/companies/<empresa_id>/api-keys \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"label":"integracion-test"}'
# -> {"id": "...", "api_key": "pqr_...", ...}

# 4. Usar la key para operar como esa empresa (esto NO usa JWT — es el mecanismo de dispositivos/integraciones)
curl -s -X POST http://localhost:8000/api/v1/devices \
  -H "X-API-Key: pqr_..." -H "Content-Type: application/json" \
  -d '{"tipo":"masajes","ubicacion":"Local Centro"}'

curl -s http://localhost:8000/api/v1/devices -H "X-API-Key: pqr_..."
```

Con dos empresas y dos keys distintas podés confirmar el aislamiento: la key de la empresa B nunca ve los devices de la empresa A (ni en el listado ni pidiéndolos por id — da 404, no 403, para no filtrar que el recurso existe).

### Correr tests / lint de api-core

```bash
cd services/api-core
uv sync
uv run pytest
uv run ruff check .
uv run mypy app
```

(También se puede correr dentro del contenedor: `docker compose run --rm api-core uv run pytest`.)

## Panel admin (Next.js)

`panel-admin/` es un Next.js (App Router, TypeScript, Tailwind, TanStack Query) que consume `api-core` con JWT — un único login, pero **dos portales distintos según el rol** de quien entra (`super_admin` vs `empresa_admin`/`operador`, ver más abajo). Diseño propio — consola oscura, acento lavanda (`#9184d9`), sin modo claro (elección deliberada, no falta pulir).

**Vistas de super-admin** (plataforma completa, cross-empresa):

- **Dashboard** — empresas, dispositivos en línea, dispositivos que necesitan atención, distribución por estado, alertas (device offline hace rato, empresa sin dispositivos todavía). "Ingresos de la plataforma" (el negocio propio, suscripciones) sigue en `—` con la razón exacta — depende de Preapproval, bloqueado. El panel de "Transacciones recientes · clientes finales" todavía no tiene su endpoint cross-empresa (el dinero de las máquinas, ahora real vía `payments-worker`, se ve por empresa/dispositivo en `/companies/{id}` y `/mi-empresa` — ver sección de `payments-worker`).
- **Dispositivos** — listado global cross-empresa, búsqueda + filtros por estado.
- **Empresas & Licencias** — alta de empresas (crea también su primer usuario, ver abajo), con la suscripción y el próximo cobro reales de cada una.
- **Detalle de empresa** — el flujo real de 3 pasos para anclar un dispositivo (ver abajo), sección **Accesos** (activar/agregar logins de la empresa), sección **Efí Pay** (cargar su cuenta), **Actividad** con dinero real por dispositivo (ingresos, transacciones exitosas/no aprobadas), sección **Suscripción y facturación** (asignar un plan, ver facturas, marcarlas pagadas — reactiva las licencias al toque, mismo endpoint que usa `billing-worker`), y una **Zona de peligro** para borrar la empresa entera.
- **Lab** — probar el flujo de cobro completo (QR real → checkout-web → Efí Pay → MQTT) contra un dispositivo de prueba fijo, sin necesitar una API key ni un cliente de verdad. Ver sección propia más abajo.
- **Documentación** (`/docs`) — referencia técnica de cómo funciona todo, ver sección propia.

Todavía no hay WebSocket en tiempo real (§7 del doc) — refresca con polling de TanStack Query, no push.

### Portal self-service de cada empresa (`/mi-empresa`)

Hasta hace poco, **todo** lo configuraba el super-admin por cada empresa — la empresa nunca tocaba nada. El modelo de roles (`super_admin`/`empresa_admin`/`operador`) ya existía en el schema desde el día uno, sin conectar a ningún flujo real. Ahora sí: una empresa se loguea con sus propias credenciales y en `/mi-empresa` da de alta sus propios dispositivos, arma sus propios planes de precio, y ve sus propias estadísticas — todo aislado por RLS, sin que nadie más pueda verlo ni tocarlo.

- **Alta de la empresa**: sigue siendo solo por super-admin (`POST /companies`, con un campo nuevo `admin_email`) — la empresa nunca se autoregistra sola. Ese alta crea DE UNA su primer usuario (`empresa_admin`) con una contraseña temporal random, mostrada **una única vez** en el panel (mismo criterio que una API key) — hay que pasársela a la empresa a mano.
- **Empresas dadas de alta antes de que existiera este portal se quedaron sin ningún usuario** (el `admin_email` recién se volvió obligatorio después) — `POST /companies/{id}/users` (sección "Accesos" en el detalle de la empresa) activa el login retroactivamente, o agrega un segundo usuario (ej. un `operador` de turno) a cualquier empresa. Mismo criterio de contraseña-temporal-mostrada-una-vez.
- **Límite de dispositivos por plan**: cada `SubscriptionPlan` ahora tiene `max_devices`. Una empresa sin suscripción activa no puede dar de alta ningún dispositivo; con una activa, `POST /me/devices` (o `POST /me/enrollments/link`, ver abajo) bloquea con un 403 claro apenas llega al límite ("Tu plan permite hasta N dispositivos — ya tenés N").
- **La empresa puede vincular hardware real sola** — `POST /me/enrollments/link`, equivalente self-service de `POST /companies/{id}/enrollments/link` (ver "Cómo anclar un dispositivo" abajo): ingresa el código de 6 dígitos que muestra la pantalla del device y recibe el mismo certificado real firmado por la CA propia, sin depender de que un super-admin lo haga por ella. `device_enrollments` no tiene RLS a propósito — la única autorización real es conocer el código físico en pantalla, igual en las dos versiones.
- **Dinero real, no solo conteo de sesiones** — `CompanyStatsOut`/`company_stats()` (compartido entre `/me/stats` y `/companies/{id}/stats`) suma `Transaction.monto_centavos` real por empresa y por dispositivo: ingresos totales, transacciones exitosas, y "no aprobadas" (ver nota sobre el webhook más abajo). Antes solo contaba sesiones por estado, sin ningún dato de plata.
- **Todo vía `/me/*`** (`app/api/v1/me.py`) — ningún endpoint de este portal recibe un `empresa_id` por parámetro, sale del JWT. Evita por completo la clase de bug "puedo pedir los datos de otra empresa cambiando el id en la URL".
- **Borrado con confirmación tipeada** — una empresa puede borrar sus propios dispositivos (`/mi-empresa`, botón "Eliminar"); un super-admin puede borrar cualquier empresa entera o cualquier device puntual (`/companies/{id}`, sección "Zona de peligro" + botón por device). Los tres son irreversibles y en cascada (ON DELETE CASCADE a nivel DB) — para evitar un click de más, el botón de borrar queda deshabilitado hasta tipear/pegar exacto el nombre de la empresa (o el UUID completo del device — `ubicacion` puede estar vacía o repetida, no sirve como confirmación única) en `ConfirmDeleteDialog`. El backend vuelve a validar ese mismo valor (`DELETE .../{id}?confirm_nombre=...` / `?confirm_id=...`, 400 si no matchea) — la protección no depende solo del cliente, un script que llame al endpoint sin ese cuidado también queda bloqueado.
- **UI visual por rubro** (`components/DeviceVisualCard.tsx`) — `/mi-empresa` ya no lista dispositivos como filas de tabla: cada uno es una tarjeta con un ícono animado por estado real (offline atenuado y quieto, online con respiración suave, activo con animación propia) y por `DeviceTipo` — lavadora/secadora (primer rubro, cliente de lavandería) tienen un tambor que gira de verdad mientras el device está `active`, el resto usa un ícono genérico con el mismo lenguaje de estados. `DEVICE_RUBRO` en `lib/format.ts` mapea cada `DeviceTipo` a un rubro — agregar uno nuevo (arcades, sillas de masaje, higiene) es sumar su tipo ahí; si necesita un ícono propio (no el genérico), un componente de ícono nuevo en `DeviceVisualCard.tsx` igual que `DrumIcon`. Click en una tarjeta abre el detalle (pulso, planes de precio, eliminar) en un modal — mismo patrón visual que `ConfirmDeleteDialog`.

### Lab — probar sin arriesgar un dispositivo real

`/lab` (solo super-admin) dispara una sesión de cobro **real** (no un mock) contra un dispositivo de prueba fijo — hoy, el de la empresa `unyrealsoft` — usando `POST /admin/devices/{id}/test-session`. Mismo camino exacto que un cobro real (`create_payment_session`, el mismo que usa `POST /sessions`), solo que autenticado como super-admin en vez de con una API key, así no hace falta tener una integración externa para validar que el flujo completo (pantalla → checkout-web → Efí Pay → MQTT) sigue andando después de un cambio.

```bash
docker compose up -d panel-admin   # ya viene con el resto de `docker compose up -d`
```

Abrir **http://localhost:3000** (o `http://<ip-del-server>:3000` si es remoto). Si no hay ningún `super_admin` todavía, el login lo va a rechazar — crealo primero con `POST /auth/bootstrap-superadmin` (ver arriba) y logueate con esas credenciales.

### Cómo anclar un dispositivo a una empresa

Es la pregunta que más confunde, así que quedó como flujo explícito de 3 pasos en el detalle de cada empresa (`/companies/{id}`), no escondido en docs:

1. **Generar una API key** — la credencial que va a usar el dispositivo para autenticarse contra `api-core` fuera del flujo de enrolamiento (ej. para futuras APIs propias del device, no MQTT).
2. **Vincular el dispositivo por código de emparejamiento** — el `device-agent` genera su propio par de claves al primer boot, pide un CSR firmado (`POST /enrollments`) y muestra un código de 6 dígitos en pantalla. Ese código se ingresa acá (`POST /companies/{id}/enrollments/link`) o, si la empresa ya tiene su propio login, desde `/mi-empresa` (`POST /me/enrollments/link`, mismo mecanismo) — crea el `Device` y le emite un certificado real firmado por la CA propia (§6). También hay un atajo "Registrar sin certificado" (en los dos portales) para probar la plataforma sin esperar al dispositivo — ese device no va a poder conectarse por mTLS.
3. **Conectar** — cada dispositivo registrado tiene un botón "Ver cómo conectar este dispositivo" con el comando para levantar el simulador apuntando a él en modo manual (`SIM_EMPRESA_ID`/`SIM_DEVICE_ID`, MQTT plano). Si en cambio se lo dejó sin esas vars, se enrola solo por el flujo del paso 2 y se conecta por mTLS real — es lo recomendado.

**Cómo resuelve la URL de la API (`lib/api.ts`):** sin dominio/TLS todavía, el panel arma la URL de `api-core` usando el mismo host desde el que se abrió la página (`window.location.hostname:8000`) — funciona igual por IP pública, `localhost` o túnel SSH, sin hardcodear nada. Por eso `API_CORS_ORIGINS=*` en `.env` (Starlette igual refleja el `Origin` real cuando hay credentials, no manda un `*` literal — ver comentario en `.env`). Cuando exista un dominio real: fijar `NEXT_PUBLIC_API_URL` como build arg (`PANEL_NEXT_PUBLIC_API_URL` en `.env`, ver `docker-compose.yml`) y volver `API_CORS_ORIGINS` a ese dominio específico.

```bash
# desarrollo con hot-reload, fuera de Docker
cd panel-admin
npm install
npm run dev   # http://localhost:3000, pega contra la API que tengas levantada
```

## mqtt-bridge + device-agent (simulador de dispositivo)

`device-agent` es el firmware real (docs §1.2), corriendo hoy en modo consola: `display.py`/`actuators.py` imprimen en vez de tocar GPIO/SPI. Cuando llegue la Pi, es lo único que hay que reemplazar — la máquina de estados, el cliente MQTT y el enrolamiento con certificado ya son los definitivos.

**Identidad y conexión — dos modos, según qué variables se pasen:**

- **Enrolamiento real (recomendado, §6)**: sin `SIM_EMPRESA_ID`/`SIM_DEVICE_ID`, el device genera su propio par de claves (nunca sale del container/dispositivo), pide un CSR firmado (`POST /enrollments`) y muestra un código de 6 dígitos por consola. Un admin lo vincula desde el panel (paso 2, arriba) o por API (`POST /companies/{id}/enrollments/link`), lo que emite un certificado real firmado por la CA propia. El device lo persiste en `DEVICE_DATA_DIR` (`/data/device` en el container) y se conecta a EMQX por **mTLS real** en el puerto 8883 — sobrevive reinicios sin volver a enrolar. Si el código expira (15 min) antes de que alguien lo vincule, genera uno nuevo solo.
- **Manual (atajo, sin certificado)**: con `SIM_EMPRESA_ID`/`SIM_DEVICE_ID` seteados, usa esos ids directo y se conecta en MQTT plano (puerto 1883) — sin CA, sin cert, útil para pruebas rápidas.

La CA misma vive en `app/ca.py` (api-core) — se genera sola la primera vez (`ca-bootstrap`, un container de una sola pasada que corre antes que `emqx`) y su clave privada queda en el volumen `ca_data`, nunca en el repo. El cert de servidor de EMQX (`emqx-cert.pem`/`emqx-key.pem`) también lo firma esa misma CA — por eso alcanza con un solo `ca-cert.pem` para que ambos lados (broker y dispositivos) se verifiquen entre sí.

No arranca con `docker compose up` (necesita un device real). La forma más fácil de conseguir los ids y el comando exacto es el flujo de 3 pasos del panel (`/companies/{id}` → sección "Conectar", ver arriba) — copia el comando ya armado. A mano por curl:

```bash
# 1. Crear empresa + api key (con el JWT de super_admin, ver arriba) y un device
curl -s -X POST http://localhost:8000/api/v1/devices \
  -H "X-API-Key: pqr_..." -H "Content-Type: application/json" \
  -d '{"tipo":"masajes","ubicacion":"Silla 1"}'
# -> anotar el "id" del device y el empresa_id de la company

# 2. Levantar el simulador con esos ids
SIM_EMPRESA_ID=<empresa_id> SIM_DEVICE_ID=<device_id> \
  docker compose --profile simulador up -d device-agent

docker compose logs -f device-agent
```

Vas a ver algo así, cada vez que el device recibe un evento:

```
[pantalla] IDLE — esperando cliente
[pantalla] QR — escanear para pagar: https://mp.example/checkout/abc123
[actuador] RELÉ -> ON
[pantalla] ACTIVO — 4s restantes
...
[actuador] RELÉ -> OFF
[pantalla] IDLE — esperando cliente
```

El "pendiente" (QR) ya no hace falta simularlo a mano — lo dispara `POST /sessions` de verdad (ver sección siguiente). `payments-worker` ya confirma pagos reales de Efí Pay (ver sección propia más abajo) y `billing-worker` ya corre el ciclo de facturación real — lo de acá abajo sigue sirviendo como atajo rápido para simular un "pagado" sin esperar un pago real, escribiendo directo al mismo canal Redis que consume `mqtt-bridge`:

```bash
EMPRESA_ID=<empresa_id>; DEVICE_ID=<device_id>

# Simula un pago confirmado (modalidad tiempo, 10 segundos) — mismo canal
# que usan payments-worker y POST /checkout/{qr_token}/pay.
docker compose exec redis redis-cli PUBLISH mqtt:outbound \
  "{\"empresa_id\":\"$EMPRESA_ID\",\"device_id\":\"$DEVICE_ID\",\"topic_suffix\":\"sessions/<session_id>\",\"payload\":{\"estado\":\"paid\",\"modalidad\":\"tiempo\",\"valor\":10}}"

# Modalidad intentos (garra) — emite pulsos en vez de countdown
docker compose exec redis redis-cli PUBLISH mqtt:outbound \
  "{\"empresa_id\":\"$EMPRESA_ID\",\"device_id\":\"$DEVICE_ID\",\"topic_suffix\":\"sessions/<session_id>\",\"payload\":{\"estado\":\"paid\",\"modalidad\":\"intentos\",\"valor\":3}}"

# Comando del backend (ej. desde el panel admin)
docker compose exec redis redis-cli PUBLISH mqtt:outbound \
  "{\"empresa_id\":\"$EMPRESA_ID\",\"device_id\":\"$DEVICE_ID\",\"topic_suffix\":\"commands\",\"payload\":{\"accion\":\"desactivar\"}}"

# Suspensión de licencia (billing-worker, cuando exista)
docker compose exec redis redis-cli PUBLISH mqtt:outbound \
  "{\"empresa_id\":\"$EMPRESA_ID\",\"device_id\":\"$DEVICE_ID\",\"topic_suffix\":\"license\",\"payload\":{\"estado\":\"suspendido\"}}"
```

Para confirmar que todo llegó a Postgres:

```bash
docker compose exec postgres psql -U plataforma -d plataforma_qr \
  -c "SELECT estado, ultimo_heartbeat_at FROM devices;"
```

Y para probar el **Last Will and Testament** (docs §2.3 — el broker detecta una desconexión abrupta y marca el device offline solo): `docker kill $(docker compose ps -q device-agent)` y volvé a mirar la tabla — `estado` debería pasar a `offline` sin que nadie lo haya publicado a mano.

### Offline por timeout (más allá del LWT)

El LWT solo cubre una desconexión TCP abrupta — un proceso colgado con el socket todavía vivo (o un keepalive largo) nunca dispara el LWT, así que sin nada más ese device queda "online" en el panel para siempre aunque no mande heartbeat hace horas. `mqtt-bridge` corre un barrido periódico (`app/offline_sweep.py`) que marca `offline` cualquier device `idle`/`active` sin heartbeat reciente — o que nunca mandó ninguno, pasado el mismo umbral desde que se creó. No toca `suspendido` ni `maintenance` (son estados de negocio, no de conectividad).

Configurable por variable de entorno (default: umbral 90s = 3x el `HEARTBEAT_INTERVAL_SEG` de 30s de `device-agent`, barrido cada 30s):

```bash
OFFLINE_THRESHOLD_SEG=90
OFFLINE_SWEEP_INTERVAL_SEG=30
```

Para probarlo sin esperar 90s reales: marcá un device como si hubiera heartbeateado hace rato (el próximo barrido, a lo sumo 30s después, lo va a pasar a `offline` solo).

```bash
docker compose exec postgres psql -U plataforma -d plataforma_qr -c \
  "UPDATE devices SET estado='idle', ultimo_heartbeat_at = now() - interval '5 minutes' WHERE id='<device_id>';"

sleep 35 && docker compose exec postgres psql -U plataforma -d plataforma_qr \
  -c "SELECT estado FROM devices WHERE id='<device_id>';"   # -> offline
```

### Firmware real en la Pi (pantalla + actuadores)

`display.py` y `actuators.py` tienen dos backends cada uno, elegidos por variable de entorno — default sigue siendo consola (lo que corre en el simulador), el real es opt-in:

```bash
DISPLAY_DRIVER=ili9341     # default: console
ACTUATOR_DRIVER=gpio       # default: console
```

**Pantalla** — módulo SPI de 2,4" (240x320), controlador **ILI9341**. Comprado como marca "SHCHV" (marca de vendedor, no de fabricante) — identificado como clon de la **LCDWIKI "2.4inch RPi Display For RPi 3A+", SKU MPI2411** (touch resistivo XPT2046, aunque acá no se usa touch). Usa `adafruit-circuitpython-rgb-display` + `Adafruit-Blinka`, no `luma.lcd` como se especulaba en el doc original antes de tener el hardware confirmado. El QR ya se genera de verdad (librería `qrcode`), no es más un placeholder de texto.

**⚠️ Nunca instalar el driver de kernel del fabricante (`goodtft/LCD-show`, `dtoverlay=tft9341` en `config.txt`) junto con este firmware.** Son dos formas incompatibles de manejar la misma pantalla — el driver de kernel controla el SPI/GPIO desde el kernel (framebuffer `/dev/fb1`), este código lo hace desde userspace (`spidev` + `digitalio`). Si los dos están activos a la vez, pelean por el mismo hardware y el resultado es pantalla en blanco o contenido mezclado — pasó de verdad probando esto. Si en algún momento se instaló ese driver (por ejemplo, para usar su script como referencia), revertirlo comentando la línea `dtoverlay=tft9341...` en `/boot/firmware/config.txt` y reiniciando alcanza — no hace falta desinstalar nada más, este firmware no necesita ningún dtoverlay de pantalla, solo `dtparam=spi=on`.

**Diseño "Pantalla QR 2.4"** — la paleta y el layout de TODA la pantalla física (idle/vidriera, QR de una sesión puntual, countdown, error, offline, suspendido, código de emparejamiento, setup de wifi) implementan un diseño hecho en Claude Design, importado a mano: fondo dorado/ámbar sólido (`#F2B90C`) con un resplandor suave arriba, tarjetas claras (`#FFFDF4`) para el contenido, y texto en ink oscuro (`#191307`/`#4A3403`) — reemplaza la paleta violeta/cian oscura que tenía antes. **Panel-admin y checkout-web se quedan con la paleta violeta/cian** — este cambio de marca es solo del dispositivo físico, decisión explícita.

La pantalla de QR (`_draw_qr_screen()` en `display.py`, la más visible — es la que está en pantalla la mayor parte del tiempo, mostrando la vidriera) tiene: hora real arriba (no batería/señal — el mockup original simulaba un teléfono, pero este device no tiene ninguna de las dos), un halo detrás de la tarjeta del QR que pulsa lento, un barrido (scanline) sobre la tarjeta, y una píldora ONLINE/OFFLINE abajo — **conectada a la conexión MQTT real** (`mqtt_client.py` llama `display.set_online()` en sus callbacks de connect/disconnect), no un valor decorativo. El QR en sí siempre fue real y escaneable (librería `qrcode`) — lo único que venía del mockup original era el patrón decorativo, reemplazado por el QR de verdad.

El redibujado corre en una tarea de fondo separada de `show_*` (`display.run_render_loop()`, arrancada en `main.py`), a `DISPLAY_FPS` (default 2.5) — así el halo/scanline se sienten vivos incluso cuando el contenido no cambió, sin acoplarse a la cadencia con la que la máquina de estados llama a cada pantalla. Las animaciones usan el reloj real (no delta de frame), así que se ven razonables aunque el fps sea bajo — a diferencia de un scanline a 60fps en un navegador, acá se ve como un salto lento entre posiciones; subí `DISPLAY_FPS` si en la pantalla real se ve muy entrecortado.

```bash
DISPLAY_DC_PIN=D22       # default — pin físico 15 = GPIO22 (LCD_RS en el manual del fabricante)
DISPLAY_RST_PIN=D27      # default — pin físico 13 = GPIO27 (LCD_RST)
DISPLAY_CS_PIN=CE0       # default — pin físico 24 = GPIO8 (LCD_CS)
DISPLAY_ROTATION=0       # default — 0 = vertical nativo (240x320, como está armado el diseño real), 90 = horizontal (320x240)
DISPLAY_BAUDRATE=24000000
DISPLAY_FPS=2.5          # cuántas veces por segundo se redibuja la pantalla
```

Estos tres pines (DC/RST/CS) están **confirmados contra el módulo físico real** — no son una convención genérica. Se sacaron por dos vías independientes que coincidieron exacto: (1) decodificando con `dtc` el overlay que trae el propio driver del fabricante (`dtc -I dtb -O dts ~/LCD-show/usr/tft9341-overlay.dtb`, buscando `dc-gpios`/`reset-gpios`), y (2) la tabla de pines del manual oficial de LCDWIKI (pin 13 = LCD_RST, pin 15 = LCD_RS, pin 24 = LCD_CS). SCK/MOSI/MISO no se tocan — son los fijos de SPI0 (pines 23/19/21), y el manual confirma que coinciden.

Se puede ver cómo queda cada pantalla **sin hardware, generando PNGs reales**: `uv run python scripts/render_preview.py` (dentro de `device-agent/`) escribe una captura por pantalla en `scripts/preview_out/` — es como se valida cualquier cambio de diseño antes de probarlo contra la pantalla física. Hardware ya desplegado con `DISPLAY_ROTATION=90` explícito en su `.env` no toma el nuevo default solo — hay que sacar esa línea (o ponerla en `0`) a mano.

**Actuador** — un único relé, un único pin, que simula la línea de "coin-in"/crédito que espera CUALQUIER máquina coin-op (silla de masaje, garra, lo que sea), vía `gpiozero`.

```bash
PULSE_PIN=6          # default — GPIO6 (pin físico 31). A propósito FUERA
                     # del rango de pines 1-26, que la pantalla HAT tapa
                     # físicamente (ver nota abajo) — no por elección, por
                     # necesidad física, no eléctrica.
PULSE_SEG=0.1        # duración de cada pulso — default local, pisable por dispositivo (ver abajo)
PULSE_GAP_SEG=0.1    # pausa entre pulsos — idem
```

**Ojo con el rango de pines que tapa la pantalla, no solo los que usa.** La pantalla LCDWIKI (§ arriba) es un HAT de 26 pines (headers hembra que se enchufan directo sobre los pines 1-26 del header de 40 de la Pi) — pero **eléctricamente solo usa 6 de esos 26** (13/RST, 15/DC, 19/21/23 SPI, 24/CS). Los otros 20 quedan físicamente inaccesibles para un jumper igual, tapados por la placa — no importa que estén "libres" del lado eléctrico. Cualquier cable adicional (relé, sensores, lo que sea) tiene que ir en los pines **27 en adelante**, que sobresalen del borde de la pantalla y quedan expuestos de verdad. `PULSE_PIN` se corrigió de GPIO23 (dentro del rango tapado, nunca se hubiera podido cablear sin desarmar la pantalla) a GPIO6.

**Por qué un solo relé para cualquier tipo de máquina:** no hay forma de saber de antemano si un dispositivo dado va a terminar conectado a una silla o a una garra — así que en vez de tener dos mecanismos distintos (un relé sostenido por N segundos para la silla, pulsos discretos para la garra), todo se unificó a un único mecanismo: **siempre se manda un pulso de crédito**, sea cual sea el tipo de máquina. Es el mismo patrón que usa cualquier equipo coin-op real: un crédito arranca la máquina, y es la MÁQUINA la que sabe cuánto dura ese crédito (su propio temporizador interno, configurado en ella misma — no algo que controle la Pi).

- **Modalidad `intentos`** (garra): manda `valor` pulsos — 1 crédito = 1 intento, 1:1.
- **Modalidad `tiempo`** (silla): manda **un solo pulso**, sin importar el valor — la silla arranca con ese crédito y corre por el tiempo que tenga configurado ella misma. La cuenta regresiva en la pantalla del dispositivo sigue mostrándose, pero es puramente una estimación visual para el cliente — ya no sostiene ningún relé, ni controla cuándo se apaga la máquina de verdad.

Estos son los mismos sistemas de crédito por pulso que ya usan las máquinas arcade/garra — un estándar viejo, heredado de los aceptadores de monedas mecánicos: la placa espera un cierre de contacto momentáneo (cada pulso suma 1 crédito, salvo que la placa tenga configurado un multiplicador propio — casi siempre 1:1). Un relé es la forma correcta de simularlo, imitando el switch del aceptador real. El timing que tolera cada placa varía por fabricante/modelo — 50-150ms de pulso con un espacio similar es el rango típico de la industria; muy rápido arriesga que la placa fusione dos pulsos en un crédito (debounce), muy lento hace que cargar varios créditos tarde de más.

Como cada máquina física puede necesitar un timing distinto, `devices.pulso_ms`/`pulso_gap_ms` (nullable — `null` = usa el default local de arriba) se pueden ajustar por dispositivo desde el panel (`/mi-empresa` para la empresa, o el detalle de empresa para super-admin — `PATCH /me/devices/{id}` o `PATCH /companies/{empresa_id}/devices/{id}`). El valor viaja en el mismo mensaje MQTT que confirma el pago (`{"estado": "pagado", ..., "pulso_ms": ..., "pulso_gap_ms": ...}`) — `device-agent` lo usa solo para esa activación puntual, sin tocar el `.env` de la Pi. Probado de punta a punta: `PATCH` con 150ms/120ms → confirmado en el payload MQTT real capturado con `mosquitto_sub`.

**Estado real en hardware (probado en la Pi, confirmado end-to-end — ✅ no solo en el dev server):** pantalla, actuadores, enrolamiento y MQTT/mTLS funcionando juntos en el dispositivo físico. La causa real de la pantalla en blanco (después de descartar pines, SPI, secuencia de init byte a byte contra el driver de kernel real, alimentación) fue **`COIN_PIN=27` pisando a `DISPLAY_RST_PIN=D27`** (mismo GPIO27, `COIN_PIN` renombrado desde entonces a `PULSE_PIN` al unificar silla/garra a un solo mecanismo, ver arriba): `gpiozero.OutputDevice` reclama el pin y lo deja en LOW al arrancar, sosteniendo la línea de RESET del panel permanentemente activa — corregido moviendo ese pin a GPIO23. Después de eso aparecieron dos problemas más, cada uno real y encontrado en la Pi:

- **Dos instancias del firmware corriendo a la vez** (una manual por SSH + `device-agent.service` de systemd ya activo de fondo) — ambas peleando por la misma pantalla SPI, mostrando códigos de emparejamiento distintos alternando. `systemctl restart device-agent` con una sola instancia activa lo resolvió.
- **MQTT (puerto 8883, mTLS) rechazaba la conexión desde la Pi** aunque el broker respondía perfecto desde el propio VPS — dos capas de firewall sin regla para 1883/8883: el `ufw` del sistema operativo Y el firewall de red del panel de Contabo (una capa completamente aparte). Hubo que abrir el puerto en ambos.
- **Con el firewall resuelto, apareció un error de verificación TLS** (`certificate verify failed: IP address mismatch`): el certificado de servidor de EMQX (`services/api-core/app/ca.py`) solo tenía `DNSName("emqx")`/`DNSName("localhost")` en su SAN, nunca la IP pública del VPS — válido para tráfico interno del docker network, no para un device real conectando por IP. Se agregó `EMQX_PUBLIC_HOST` (env var, default `localhost`) que se suma al SAN como `IPAddress` (o `DNSName` si no parsea como IP, para cuando haya un dominio real) — ver `_emqx_san_entries()` en `ca.py`.

Lo que sí es robusto y no depende de resolver lo anterior: si la inicialización falla por lo que sea (pines mal, no hay SPI, corriendo en un container sin acceso a GPIO), cae sola a consola con un warning en vez de tirar abajo el proceso — un device sin pantalla/actuador igual tiene que poder cobrar y conectarse.

### Portal de configuración de WiFi (hotspot + captive portal)

Antes de que exista OAuth Connect de MP era el próximo cuello de botella obvio: ¿cómo le das wifi a un dispositivo que todavía no tiene wifi? Configurarlo "desde la plataforma" no funciona — sin red, el device no puede llegar a la plataforma (huevo y gallina). La solución implementada es el patrón estándar de productos IoT: **el dispositivo prende su propio hotspot cuando no encuentra ninguna red conocida**, y sirve una páginita para que quien lo está instalando cargue el wifi real desde su celular — nada de teclado físico.

Corre como proceso aparte de `device-agent` (`app/wifi_portal/`, servicio systemd `wifi-portal.service` que corre ANTES y del que depende `device-agent.service` — ver `bootstrap-pi.sh`), porque gestionar la red es una responsabilidad distinta de cobrar/conectar MQTT:

1. Al arrancar, espera hasta 45s a que NetworkManager se conecte solo a alguna red ya guardada (pasa en cada reboot normal, una vez configurado la primera vez).
2. Si no hay ninguna, prende un hotspot `QR-Setup-XXXX` (últimos 4 caracteres de la MAC de `wlan0`, contraseña `qrpagos1234` — ver `AP_PASSWORD` en `app/wifi_portal/__main__.py` si hace falta cambiarla) y lo muestra en la pantalla física (`display.show_wifi_setup`).
3. Sirve un formulario en `http://192.168.4.1` (FastAPI, mismo lenguaje visual que el resto) — SSID (con lista de redes visibles) + contraseña.
4. Al enviar el formulario, intenta conectarse de verdad con `nmcli`. Si funciona, apaga el hotspot solo y el servicio termina — `device-agent.service` arranca automáticamente después (por la dependencia de systemd).

**Verificado contra hardware real:** el modo hotspot del chip wifi del Zero 2W funciona (`nmcli device wifi hotspot` levanta el AP de verdad) — encontradas y corregidas en el camino la IP real que queda en `wlan0` (no es el `192.168.4.1` de los tutoriales clásicos de hostapd+dnsmasq, ver `get_hotspot_ip()`) y un caso de pantalla en blanco si el hotspot fallaba. **Corregido pero todavía sin probar en hardware real:** `wlan0` sirve el hotspot Y es la misma interfaz que se reconecta a la red real — al llamar a `nmcli device wifi connect` para unirse a la red de destino, lo más probable es que el propio hotspot caiga antes de que el celular reciba la respuesta HTTP, así que `/connect` ya no promete un "Conectado ✓" (imposible de garantizar), solo confirma que el intento arrancó — la confirmación real queda en la pantalla física del dispositivo. Falta validar en la Pi real que esto efectivamente deja al portal usable para reintentar si la contraseña está mal. **No verificado:** si el navegador del celular abre el portal solo (no hay detección de portal cautivo específica por SO — por eso la pantalla del dispositivo siempre muestra la URL a mano como respaldo garantizado, en vez de depender de que el popup automático funcione).

**Qué son esas variables y de dónde salen:**

| Variable | Qué es | Valor |
|---|---|---|
| `DISPLAY_DRIVER` / `ACTUATOR_DRIVER` | Le dicen al firmware "usá el hardware real, no consola" | Siempre `ili9341`/`gpio` en la Pi — son fijas, no cambian nunca |
| `MQTT_HOST` / `API_BASE_URL` | Dónde está el backend (EMQX + api-core) | La IP pública del VPS — hoy `169.58.100.199` (o el dominio, cuando exista uno) |

Ninguna de las dos "varía" de verdad — toda Pi que se enrole habla con el mismo VPS. Por eso no tiene sentido tipearlas a mano cada vez: `bootstrap-pi.sh` te las pregunta **una sola vez** (con el VPS ya precargado como default) y las guarda en `device-agent/.env` (no se versiona — queda local a esa Pi), que el firmware lee solo al arrancar. También te ofrece instalarse como servicio `systemd`, así arranca solo en cada boot y se reinicia solo si se cae — ni siquiera hace falta dejar una sesión SSH abierta.

**Instalación completa en la Pi real** (no vía este `docker-compose.yml` — ese es para el stack completo en el VPS; en la Pi corre standalone apuntando al VPS):

```bash
# En la Pi, con SSH y red andando (Raspberry Pi OS Lite 64-bit):
git clone https://github.com/jonathanlarrarte/redemption-QR.git
cd redemption-QR/device-agent
./scripts/bootstrap-pi.sh
```

El script instala `uv` + Python 3.12 + dependencias, habilita SPI si hace falta, te suma a los grupos `gpio`/`spi`, te pregunta la IP del VPS (Enter para aceptar el default), escribe `.env`, pregunta si querés instalar `wifi-portal` + `device-agent` como servicios systemd (`sudo systemctl start wifi-portal device-agent` / `sudo journalctl -u wifi-portal -u device-agent -f` para ver los logs en vivo) y, por último, si querés instalar Tailscale (ver abajo). Si el dispositivo no tiene wifi todavía, en vez de conectar `device-agent` vas a ver el hotspot `QR-Setup-XXXX` — conectate con el celular y completá el wifi real en la IP que muestra la pantalla del dispositivo (normalmente `10.42.0.1`, pero es la real reportada por NetworkManager, no un valor fijo — ver `get_hotspot_ip()`). Si preferís correr todo a mano en vez de como servicio: `uv run python -m app.wifi_portal` (una vez, si hace falta wifi) y después `uv run python -m app.main` (ambos leen el `.env` solos).

Sin `EMPRESA_ID`/`DEVICE_ID`, se enrola solo con certificado real (§6) — código de emparejamiento en la pantalla física esta vez, no en la consola.

Para actualizar el código de la Pi más adelante (después de cambios en el VPS): `git pull` desde `redemption-QR/` y listo — no hace falta correr `bootstrap-pi.sh` de nuevo salvo que hayan cambiado las dependencias (`pyproject.toml`), en cuyo caso alcanza con `uv sync`.

### Administración remota con Tailscale

Un dispositivo instalado en el local de un cliente no tiene IP pública ni puerto abierto — sin esto, la única forma de entrar por SSH es estando en la misma red física. `bootstrap-pi.sh` ofrece instalar [Tailscale](https://tailscale.com) (`curl -fsSL https://tailscale.com/install.sh | sh` + `sudo tailscale up --hostname=...`) al final del proceso: crea una red privada (WireGuard) entre todos los dispositivos de tu cuenta, sin importar en qué red física esté cada uno ni si tiene NAT/firewall/IP pública — el mismo usuario y clave SSH de siempre (`ssh validator@<nombre-tailscale>` en vez de `validator@validator.local`) sigue funcionando igual, Tailscale solo agrega un camino de red nuevo. Requiere que el dispositivo tenga salida a internet por la wifi real que configuró el portal de arriba — si todavía está en modo hotspot (sin wifi real), Tailscale no tiene por dónde salir.

Para una Pi que ya está instalada sin Tailscale, correr a mano en ella: `curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up --hostname=qr-pagos-<algo>`. La primera vez imprime un link de login — abrilo una sola vez desde cualquier dispositivo logueado en la misma cuenta de Tailscale; después de eso, la sesión queda guardada en el equipo y sobrevive reboots solo.

## POST /sessions — flujo de cobro real (sin pasarela real todavía)

`POST /sessions` es lo que llama el dispositivo para iniciar un cobro (§3.4 del doc). Ya está conectado de punta a punta: crea la sesión, genera un `qr_token`, y publica al canal `mqtt:outbound` — `mqtt-bridge` lo reenvía por MQTT y `device-agent` muestra el QR **automáticamente**, sin publicar nada a mano. El QR codifica una `checkout_url` real, propia (`checkout-web`, ver sección abajo) — lo único que sigue siendo mock es el pago en sí adentro de esa página, porque la integración con la pasarela real (Efí Pay, credenciales de pruebas pendientes) todavía no existe.

```bash
API_KEY=pqr_...       # de la empresa dueña del device (ver panel, paso 1)
DEVICE_ID=<device_id>

# 1. Crear un plan de precio (una vez; podés reusarlo) — o desde el panel,
#    paso 3, sección "Planes de precio" de cada dispositivo.
curl -s -X POST http://localhost:8000/api/v1/pricing-plans \
  -H "X-API-Key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"nombre":"5 intentos","modalidad":"intentos","valor":5,"precio_centavos":1000000}'
# -> anotar el "id" del plan

# 2. Crear la sesión — el device-agent conectado a este DEVICE_ID muestra el
#    QR solo, apuntando a checkout-web
curl -s -X POST http://localhost:8000/api/v1/sessions \
  -H "X-API-Key: $API_KEY" -H "Content-Type: application/json" \
  -d "{\"device_id\":\"$DEVICE_ID\",\"pricing_plan_id\":\"<plan_id>\"}"
# -> el checkout_url de la respuesta es lo que codifica el QR
```

Ahí termina lo que hace el dispositivo — el resto (ver precio, confirmar el pago) pasa en `checkout-web`, la página que abre el cliente final al escanear.

`GET /sessions/{id}` es el polling de respaldo (§3.4) — si la sesión sigue `pendiente` y ya pasó `expira_at` (5 minutos por default, `SESSION_TTL_MINUTES` en `app/api/v1/sessions.py`), la marca `expirado` en esa misma llamada y avisa al dispositivo por MQTT. No hace falta un cron aparte para esto — es expiración perezosa, se resuelve la primera vez que alguien pregunta por esa sesión.

## checkout-web (Next.js) — lo que ve el cliente final

Página pública (sin login) que abre quien escanea el QR del dispositivo con el celular — servicio propio, separado de `panel-admin`, mismo stack (Next.js 15 + Tailwind) y misma paleta visual (para que se sienta la misma marca que ya vio en la pantalla física).

**Máquina autoasistida — dos rutas, no una:**

- `app/d/[deviceId]/page.tsx` — la **vidriera**, lo que el dispositivo tiene codificado en pantalla SIEMPRE (fijo, nunca cambia — ver `device-agent/app/display.py`). Sin auth: `device_id` no es secreto, es un identificador público como el nombre de un local. Lista los planes disponibles (`GET /api/v1/devices/{device_id}/storefront`), el cliente elige uno, y recién ahí se crea la sesión real (`POST /api/v1/devices/{device_id}/checkout`) — antes de esto, ninguna sesión existe todavía.
- `app/[token]/page.tsx` — la sesión ya creada (con plan y precio fijos), donde se paga. A esta se llega desde la vidriera, o directo si algo externo con una API key llamó a `POST /sessions` (integraciones, no el flujo normal de un cliente escaneando).

Este diseño reemplazó uno anterior donde el QR solo aparecía si algo externo disparaba una sesión — no servía para una máquina de autoservicio real (una silla de masajes en un centro comercial no puede esperar a que alguien la "active" primero).

- `GET /api/v1/checkout/{qr_token}` — precio, modalidad/valor, nombre de la empresa y del dispositivo, estado de la sesión. Sin auth: el `qr_token` (`secrets.token_urlsafe(24)`, 192 bits) es la autorización en sí, mismo modelo de confianza que una API key o un código de emparejamiento — nadie más lo puede adivinar.
- `POST /api/v1/checkout/{qr_token}/pay` — inicia el pago. **Con Efí Pay configurado, es real**: genera un checkout hosteado por Efí (`app/efipay.py`) y el frontend redirige ahí (`redirect_url` en la respuesta) — la sesión queda `pendiente` hasta que llega el webhook real. **Sin Efí Pay configurado**, cae sola al mock explícito de antes (marca `pagado` en el momento, sin pasar por ninguna pasarela) — mismo criterio de fallback que `display.py`/`actuators.py` en `device-agent` sin hardware real.
- Countdown en vivo hasta `expira_at`, y estados claros para sesión ya pagada / vencida / ya usada — nunca deja al cliente mirando una pantalla en blanco.
- `CHECKOUT_WEB_BASE_URL` (env var de `api-core`, ver `.env`) es lo que arma la `checkout_url` real que codifica el QR — sin dominio/TLS todavía, es `http://<ip-del-vps>:3001`.

```bash
docker compose up -d --build checkout-web   # levantarlo/actualizarlo
```

Puerto **3001** — igual que con MQTT, hay que abrirlo en **dos firewalls** si el VPS tiene uno de red aparte del `ufw` del sistema operativo (ver "Lecciones" más abajo).

### Efí Pay — integración real (pivot desde Mercado Pago)

El diseño original (§3 del doc) asumía el checkout 100% hosteado de Mercado Pago vía OAuth Connect — con el pivot a **Efí Pay** (`efipay.co`) el modelo es distinto: no hay checkout hosteado con una preference ya armada, sino un endpoint (`generate-payment`) que, con `checkout_type: "redirect"`, devuelve una URL hosteada por Efí a la que redirigís al cliente — confirmado contra la API real de pruebas. Nunca tocamos datos de tarjeta/PSE de nuestro lado, los recolecta esa página (mismo principio de "el dispositivo/backend nunca ve datos de tarjeta" del diseño original).

**Cada empresa es su propia recaudadora — no hay una cuenta de Efí Pay de la plataforma.** Las credenciales (`efipay_client_id`, `efipay_client_secret`, `efipay_webhook_token`, `efipay_office_id`) viven en `companies.efipay_*` (`client_secret`/`webhook_token` cifrados a nivel de aplicación con Fernet, `app/core/crypto.py`, key en `APP_ENCRYPTION_KEY`), no en el `.env` global. Se cargan al dar de alta la empresa (`POST /companies`, campos opcionales) o después con `PATCH /companies/{id}/efipay` (rota solo lo que mandás, un campo ausente deja lo ya guardado intacto). `app/efipay.py` recibe el `Company` en cada función en vez de leer settings globales; lo único que sigue siendo global es `EFIPAY_BASE_URL` (el host de la API de Efí, igual para cualquier comercio).

```bash
# companies.efipay_* (por empresa, no en .env) — se cargan vía API, no a mano:
# efipay_client_id       el número antes del "|" del token del dashboard de ESA empresa
# efipay_client_secret   lo que sigue después del "|" (cifrado antes de guardar)
# efipay_webhook_token   key del HMAC-SHA256 del header Signature (cifrado antes de guardar)
# efipay_office_id       NO es el "id de comercio" del dashboard — ver abajo

# .env (global, una sola vez)
APP_ENCRYPTION_KEY=...  # Fernet key — generarla con:
# python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

- **Auth**: el token que se genera en el dashboard de Efí Pay tiene formato `{id}|{secret}` (mismo formato que un personal access token de Laravel Sanctum) — se usa DIRECTO como `Authorization: Bearer {id}|{secret}`, sin ningún endpoint de intercambio OAuth de por medio. Confirmado probando contra la API real (no asumido de la doc).
- **`efipay_office_id` no es el "ID del comercio" que se ve en el dashboard** — es el id de la "sucursal" (`office`), un objeto interno distinto. Se saca con `GET /api/v1/offices/get` (con el mismo Bearer token de esa empresa) — devuelve la lista de sucursales del comercio, tomá el `id` de la default ("Principal").
- **Webhook con token por empresa — orden de validación invertido a propósito.** `POST /api/v1/webhooks/efipay` (sin auth de sesión, la autenticidad se valida con el header `Signature`, HMAC-SHA256 del body) ya no puede validar la firma primero y recién después buscar la sesión, porque el token depende de QUÉ empresa es. Se invirtió: primero se parsea el body y se busca la `PaymentSession` por `reference` (viaja en `advanced_options.references` al crear el pago, vuelve igual en `checkout.advanced_option.references[0]`), de ahí se saca la empresa, y recién con SU `webhook_token` se valida la firma. Se sigue logueando TODO lo que llega en `webhooks_log` (válido o no, sesión encontrada o no) antes de decidir si se actúa.
- **Rotar `APP_ENCRYPTION_KEY` invalida todo lo ya cifrado** — no hay forma de recuperar un `client_secret`/`webhook_token` guardado si se pierde o cambia la key sin volver a cargarlo. Guardarla con el mismo cuidado que cualquier otro secreto de `.env`, nunca en el repo.
- **Sin cerrar todavía, honesto**: el estado `"Aprobada"` es el único valor de `transaction.status` confirmado contra la doc real; cualquier otro valor NO marca la sesión como rechazada (sigue `pendiente`, el cliente puede reintentar el pago desde la misma página — un intento fallido no debería dejarlo trabado). Sí queda registrado para reporting: se crea una `Transaction` con `estado="no_aprobado"` y el texto crudo que mandó Efí Pay en `webhook_payload._estado_efipay_crudo` (nunca se asumió que dijera literal "Rechazada" — no hay ningún rechazo real confirmado todavía contra qué vocabulario usa). Esto es lo que alimenta "no aprobadas" en las estadísticas de `/mi-empresa`/`/companies/{id}` — **depende de que el webhook llegue**, así que puede estar subcontado (nunca sobrecontado) mientras siga sin resolverse por qué el webhook no se dispara de forma confiable (ver más abajo). El único método de pago habilitado hoy es **PSE** — según `GET /api/v1/offices/get`, PSE figura como `pending_gateways` en la cuenta de pruebas, lo que sugiere que hace falta activarlo desde el dashboard de Efí Pay antes de que aparezca como opción real en el checkout hosteado — no confirmado todavía con un pago de punta a punta real.

**El webhook real (`POST /webhooks/efipay`) sigue sin dispararse, y ya no es por falta de HTTPS.** Con el dominio + cert reales (ver sección "HTTPS" abajo), se probó un pago de punta a punta con tarjeta real de sandbox: el pago quedó **"Aprobada"** confirmado contra `POST /payment/transaction-status/{id}` de Efí Pay, pero `webhooks_log` siguió vacío y no llegó ningún request a `/webhooks/efipay` (confirmado revisando los logs de nginx, cero hits a esa ruta). El respaldo por polling (`GET /checkout/{qr_token}`) agarró el pago igual, así que nada del lado del cliente se rompe — pero la causa real de por qué Efí Pay no llama al webhook sigue sin identificar. La respuesta de la transacción trae `"description": "Runing Mock"` en varios campos, lo que sugiere que el ambiente de pruebas de Efí Pay podría no disparar webhooks reales aunque procese el pago — habría que confirmar esto con soporte de Efí Pay o retestearlo con credenciales de producción. La firma del webhook (`Signature`, HMAC-SHA256) tampoco está verificada contra un webhook real entrante todavía — sigue sin haber ninguno que probar.

### HTTPS real — dominio propio detrás de Cloudflare

Toda la plataforma se sirve por dominio, no por IP — 4 subdominios de `unyrealsoftapp.com`, todos con el MISMO cert Origin CA wildcard (`*.unyrealsoftapp.com`, cubre cualquier subdominio, no hace falta emitir uno nuevo por servicio):

| Subdominio | Proxy Cloudflare | Apunta a | Por qué |
|---|---|---|---|
| `playpay.unyrealsoftapp.com` | 🟠 Proxied | `api-core:8000` | login/API, y URL real para el webhook de Efí Pay |
| `admin.unyrealsoftapp.com` | 🟠 Proxied | `panel-admin:3000` | panel (login + dashboard, super-admin y self-service) |
| `pay.unyrealsoftapp.com` | 🟠 Proxied | `checkout-web:3000` | lo que ve el cliente final al escanear el QR |
| `mqtt.unyrealsoftapp.com` | ⚪ **DNS only** | EMQX `8883` (mTLS) | conexión del device-agent al broker |

`infra/nginx/` (`nginx:alpine` en `docker-compose.yml`) termina TLS con el cert Origin CA para los 3 primeros — uno `server{}` por subdominio, mismo cert, cada uno reenvía en plano al servicio interno correspondiente. El cuarto (`mqtt`) **no pasa por nginx ni por el proxy de Cloudflare** — Cloudflare no puede proxiar mTLS/TCP crudo en el plan gratuito (solo HTTP(S)), así que ese registro DNS queda "DNS only" (nube gris): solo resuelve el nombre a la IP del VPS, la conexión TLS sigue siendo directa device↔EMQX, igual que antes pero con hostname en vez de IP literal.

```bash
# .env
API_PUBLIC_BASE_URL=https://playpay.unyrealsoftapp.com
CHECKOUT_WEB_BASE_URL=https://pay.unyrealsoftapp.com
PANEL_NEXT_PUBLIC_API_URL=https://playpay.unyrealsoftapp.com     # build-time, panel-admin
CHECKOUT_NEXT_PUBLIC_API_URL=https://playpay.unyrealsoftapp.com  # build-time, checkout-web
EMQX_PUBLIC_HOST=169.58.100.199,mqtt.unyrealsoftapp.com          # lista — ver nota abajo
```

```bash
# device-agent/.env (en la Pi)
MQTT_HOST=mqtt.unyrealsoftapp.com
API_BASE_URL=https://playpay.unyrealsoftapp.com
CHECKOUT_WEB_BASE_URL=https://pay.unyrealsoftapp.com
```

- **El cert/key viven en `infra/nginx/certs/`, gitignoreado — nunca en el repo.** Se instalan a mano copiándolos ahí; no hay automatización de renovación (no hace falta, un cert Origin CA de Cloudflare puede pedirse con hasta 15 años de validez).
- **Cloudflare tiene que estar en modo "Full" o "Full (strict)"**, no "Flexible" — si no, Cloudflare le habla al origen en HTTP plano y este cert nunca se usa.
- **`NEXT_PUBLIC_API_URL` es build-time, no runtime** — Next.js lo hornea en el bundle JS al hacer `docker compose build`. Con panel-admin y checkout-web sirviéndose desde subdominios distintos al de la API, el fallback dinámico de `lib/api.ts` (mismo hostname que abrió la página, puerto 8000) deja de aplicar — hace falta fijar la variable explícita y **reconstruir la imagen** (`docker compose build panel-admin checkout-web`), un simple restart no alcanza porque el valor ya quedó compilado adentro de los `.js` estáticos.
- **`EMQX_PUBLIC_HOST` acepta una lista separada por comas** (`ca.py`, `_emqx_san_entries()`) — se pone la IP vieja y el dominio nuevo a la vez en el SAN del cert de servidor de EMQX, para no invalidar la sesión TLS de un device que todavía no migró mientras se hace la transición.
- **El servicio `ca-bootstrap` NO tiene bind-mount del código** (a diferencia de `api-core`, que sí) — corre desde la imagen ya construida. Un cambio en `app/ca.py` no se ve hasta `docker compose build ca-bootstrap`; si no, regenera el cert con el SAN viejo sin ningún error visible. Encontrado real: la primera regeneración de este cert salió con el SAN entero como un único `DNSName` con una coma adentro (`DNS:169.58.100.199,mqtt.unyrealsoftapp.com`) en vez de una `IPAddress` + una `DNSName` separadas — la imagen todavía tenía el `ca.py` de antes de este cambio.
- **Regenerar el cert de servidor de EMQX sin tocar la CA:** borrar solo `emqx-cert.pem`/`emqx-key.pem` del volumen `ca_data` (nunca `ca-cert.pem`/`ca-key.pem` — eso invalidaría todos los certs de cliente ya emitidos a devices) y volver a correr `docker compose up ca-bootstrap`, después `docker compose up -d --force-recreate emqx`.
- **Encontrado real armando el primer cert:** el que pasó el usuario tenía el SAN de un dominio completamente distinto (copiado de otro proyecto/certificado por error) — se detectó con `openssl x509 -noout -text` antes de instalar nada, y también se verificó que la private key coincidiera con el cert (`openssl x509 -modulus` vs `openssl rsa -modulus`, mismo MD5) antes de confiar en el par. Nunca instalar un cert sin decodificarlo primero.
- Puertos **80** (redirect a 443) y **443** abiertos en `ufw` y en el firewall de red de Contabo (mismo caso de siempre — dos capas separadas).
- Probado de punta a punta: los 3 subdominios HTTP(S) responden `200` con verificación de cert real (sin `-k`); el device real (Pi) reconectó a `mqtt.unyrealsoftapp.com:8883` con mTLS validado contra el nuevo SAN — confirmado viendo su `peername` (la IP pública de la red del usuario, no la del VPS) en `emqx_ctl clients list` y un heartbeat fresco en la DB.

### Ambientes de empresa (prueba/producción)

Cada empresa tiene un `ambiente` (`companies.ambiente`, enum `prueba`/`produccion`, **default `prueba`** — una empresa nueva no puede cobrar plata real hasta que un admin la pase a producción a mano). Se cambia desde el detalle de la empresa en el panel, o por API:

```bash
curl -s -X PATCH http://localhost:8000/api/v1/companies/<empresa_id>/ambiente \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"ambiente": "produccion"}'
```

Hoy este campo todavía no conecta a nada real — es la pieza que, cuando exista la integración con la pasarela real (Efí Pay, credenciales de pruebas pendientes), va a decidir qué credencial usar (test vs. producción) para esa empresa, sin tener que tocar nada más. No afecta la facturación de la plataforma (`billing-worker` trata igual a empresas de prueba y de producción) — se evaluó exceptuarlas y se decidió no hacerlo por ahora.

## Revisión de seguridad

Auditoría puntual pedida por el usuario ("validar alineado a ciber"), no un pentest completo — encontró y corrigió lo siguiente, de más a menos grave:

1. **CRÍTICO, confirmado explotable en vivo: MQTT plano (1883) sin ninguna autenticación, publicado a internet.** El listener `tcp:default` de EMQX no tiene `EMQX_AUTH*`/ACL configurado — cualquiera que se conecte, sin credenciales, tiene el mismo acceso que un device real: `mosquitto_sub -h <ip> -p 1883 -t 'empresas/#'` sin auth devolvió tráfico REAL de un device real en el momento de probarlo (heartbeats/estados de cualquier empresa, cross-tenant). `mqtt-bridge` no distingue de qué listener vino un mensaje, así que también permite forjar heartbeats/estados. Nada del stack necesita este puerto publicado al host — el simulador conecta por el nombre interno `emqx` del network de Docker. Fix: bind a `127.0.0.1` en vez de `0.0.0.0` (`docker-compose.yml`) + sacado de `ufw`.
2. **CRÍTICO: Postgres (5432) y el dashboard de EMQX (18083) alcanzables desde internet, sin aparecer en `ufw`.** Docker publica puertos escribiendo sus propias reglas DNAT en `iptables` (chain `DOCKER`), que se evalúan ANTES que las reglas `INPUT` de `ufw` — un puerto publicado con `"5432:5432"` (bind implícito a `0.0.0.0`) queda abierto a internet aunque `ufw` nunca lo mencione (confirmado: conexión TCP directa contra la IP pública del VPS respondía en ambos puertos). Fix: mismo bind a `127.0.0.1` en los tres — sigue anda igual para nginx (llega por el network interno de Docker, no por el puerto publicado) y para debug manual desde el propio VPS.
3. **ALTO: los mismos tres puertos "temporales" de HTTP plano (8000/3000/3001) seguían abiertos en paralelo a HTTPS por dominio**, permitiendo mandar login/tokens sin cifrar si alguien entraba por IP en vez del dominio — quedaron del todo migrados a dominio en la sesión anterior, ya no hacía falta. Cerrados en `ufw` y en `docker-compose.yml` (mismo bind a `127.0.0.1`).
4. **ALTO: el secret de `POST /auth/bootstrap-superadmin` (header `X-Admin-Secret`) reusaba `API_SECRET_KEY`, la misma key que firma los JWT.** Filtrar ese header (logs de proxy, error de cliente, lo que sea) hubiera filtrado también lo necesario para forjar un JWT de cualquier usuario/rol — el secreto más sensible del sistema. Separado en `BOOTSTRAP_ADMIN_SECRET`, un valor propio sin relación con la firma de JWT.
5. **MEDIO: `POST /auth/login` tenía un canal lateral de tiempo que permite enumerar emails registrados.** Con email inexistente, el código nunca llegaba a `bcrypt.checkpw` (respuesta casi instantánea); con email real y password incorrecta, sí (bcrypt tarda). Esa diferencia de tiempo por sí sola revela qué emails existen, sin necesitar la contraseña. Fix: `verify_password` corre siempre, contra un hash dummy cuando el usuario no existe — mismo tiempo en los dos casos (confirmado: ~0.7-0.9s ambos, antes hubiera sido instantáneo vs bcrypt en el caso inexistente).
6. **MEDIO: `API_CORS_ORIGINS=*` con `allow_credentials=True` seguía puesto, ya obsoleto desde que hay dominio fijo.** Starlette resuelve ese wildcard reflejando el `Origin` real recibido (nunca manda `*` literal cuando hay credentials) — en la práctica dejaba a CUALQUIER origen hacer requests autenticadas contra la API. Restringido a los dos orígenes reales que hacen `fetch()` desde el navegador (`admin.unyrealsoftapp.com`, `pay.unyrealsoftapp.com`).
7. **BAJO: la pantalla de login exponía el nombre del endpoint de bootstrap** (`POST /api/v1/auth/bootstrap-superadmin`) a cualquier visitante — información de reconocimiento gratis sobre la superficie de la API. Quitado del frontend (pedido explícito del usuario); el endpoint en sí ya estaba protegido (secret propio + autodesactivación apenas existe un super_admin, ver punto 4).
8. **BAJO: nginx no mandaba ningún header de seguridad.** Agregados `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` a los 3 `server{}` HTTPS.
9. **INFO: `cryptography` en 49.0.0 traía un CVE conocido** (oráculo de Bleichenbacher en `pkcs7_decrypt_*`, no usado en este código — acá solo se usa `Fernet` y firma/verificación de certs X.509, nunca ese path) — subido el piso a `>=50` de todos modos, sin costo. `ecdsa` (transitivo, vía `python-jose[cryptography]`) tiene un CVE de timing sin fix disponible — tampoco explotable acá porque el único algoritmo de JWT usado es `HS256` (fijo explícito en `decode_access_token`), nunca ECDSA.

**Lo que ya estaba bien y no se tocó:** contraseñas con bcrypt (no una implementación casera), API keys hasheadas con SHA-256 (correcto para un secreto de alta entropía generado por la plataforma — a diferencia de una password de usuario, no necesita un KDF lento), algoritmo de JWT fijado explícito (`HS256`) del lado del decode (previene confusión de algoritmo / ataque `alg: none`), verificación de firma de webhook con `hmac.compare_digest` (tiempo constante), RLS multi-tenant real (`set_config`), credenciales de Efí Pay cifradas por empresa (no en texto plano), sin ningún secreto commiteado nunca en el historial de git (verificado con `git log --all -p -- '*.env'` y búsqueda de `.pem`/`.key`), sin modo debug expuesto en FastAPI (stack traces no viajan al cliente en un 500).

## payments-worker — reconciliación de pagos de Efí Pay (el dinero de las máquinas)

Reemplaza el stub viejo de Mercado Pago (nunca implementado, quedó del diseño original pre-pivot a Efí Pay — ver `services/payments-worker/app/tasks.py`). Existe porque el webhook real de Efí Pay (`POST /webhooks/efipay` en api-core) **nunca se disparó ni una sola vez en toda la vida del proyecto** — confirmado con datos reales: `select count(*) from webhooks_log` da `0`, siempre, incluso con pagos de prueba genuinamente aprobados del lado de Efí Pay. El único respaldo que existía (el polling de `GET /checkout/{qr_token}`) solo funciona mientras el cliente final tenga la página del checkout abierta en el celular — si cierra la pestaña apenas termina de pagar (lo normal), la sesión se queda `pendiente` para siempre y el dispositivo nunca recibe la orden de pulsar el relé, aunque el pago haya entrado de verdad.

Celery beat corre `app.tasks.reconcile_pending_efipay_sessions` cada 30 segundos: busca sesiones `pendiente`/`expirado` con un pago de Efí Pay iniciado (`efipay_payment_id` no nulo) en las últimas 24hs, consulta el estado real contra la API de Efí Pay con las credenciales de la empresa dueña, y si está `"Aprobada"` hace exactamente lo mismo que haría el webhook si funcionara: marca la sesión `pagado`, crea la `Transaction`, y publica el pulso al dispositivo por el mismo canal Redis que usa `POST /sessions`. Mismo criterio de idempotencia que `billing-worker` (`UPDATE ... WHERE estado IN (...) RETURNING id` + `INSERT ... ON CONFLICT (referencia_externa) DO NOTHING`) — no depende de que nadie esté mirando.

```bash
# Disparar la reconciliación a mano (en vez de esperar los 30s del beat)
docker compose exec payments-worker uv run celery -A app.celery_app call app.tasks.reconcile_pending_efipay_sessions
docker compose logs payments-worker --tail 10   # {"revisadas": N, "confirmadas": N, ...}
```

**Encontrado real armando esto:** dos sesiones de prueba (pagos reales con tarjeta/PSE de sandbox) quedaron `pendiente`/`expirado` en la base, con el pago confirmado `"Aprobada"` consultando directo la API de Efí Pay — el dispositivo nunca había recibido la orden de pulsar. Se resolvieron a mano (mismo camino que ahora hace esta tarea sola) y se vio en vivo, en los logs de `mqtt-bridge`, al dispositivo pasar a `active` apenas se publicó el mensaje — confirmando que toda la cadena backend→MQTT→dispositivo funciona bien; lo único roto era que el backend nunca se enteraba del pago.

## billing-worker — facturación de la plataforma (no la de las máquinas)

Ciclo completo, distinto e independiente del dinero del cliente final (§5 del doc): plan de suscripción → suscripción por empresa → factura mensual → si queda vencida, se suspende la licencia de todos los devices de esa empresa (bloquea `POST /sessions` con 403, y el dispositivo muestra "SERVICIO SUSPENDIDO" solo, por MQTT) → al pagar, se reactiva.

```bash
TOKEN=...  # JWT de super_admin

# 1. Crear un plan de suscripción (una vez)
curl -s -X POST http://localhost:8000/api/v1/subscription-plans \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"nombre":"Plan Starter","precio_mensual_centavos":5000000,"incluye_soporte":false}'

# 2. Asignarlo a una empresa — crea la suscripción y, si ya tenía devices, sus licencias retroactivas
curl -s -X POST "http://localhost:8000/api/v1/companies/<empresa_id>/subscription" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"plan_id":"<plan_id>"}'

# 3. Disparar el ciclo a mano (en vez de esperar al cron diario de las 03:00)
docker compose exec billing-worker uv run celery -A app.celery_app call app.tasks.run_billing_cycle
docker compose logs billing-worker --tail 10   # {"facturas_generadas": N, "facturas_vencidas": N, ...}

# 4. Pagar una factura (reactiva las licencias al toque, no espera al próximo ciclo)
curl -s -X POST "http://localhost:8000/api/v1/companies/<empresa_id>/invoices/<invoice_id>/pay" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json"
```

`GRACE_DAYS_BEFORE_VENCIDA` (3 días, `services/billing-worker/app/tasks.py`) es el único parámetro de negocio que el doc dejaba sin definir — cuánto tarda una factura `pendiente` en pasar a `vencida`. Ajustalo ahí si 3 días no es lo que corresponde.

## Próximos pasos sugeridos (en orden)

1. ~~Auth real de super-admin (JWT en vez de secret compartido)~~ ✅ hecho.
2. ~~mqtt-bridge real + device-agent (simulador)~~ ✅ hecho — probado con LWT, countdown, comandos y suspensión de licencia.
3. OAuth Connect de Mercado Pago (`POST /companies/{id}/mp/connect`) — bloqueado hasta que se active la cuenta developer.
4. ~~Endpoint `POST /sessions` + lógica de expiración~~ ✅ hecho — ver sección propia más abajo. `checkout_url` es un mock explícito (nunca un link de pago real) hasta que exista OAuth Connect.
5. ~~Implementar `payments-worker`~~ ✅ hecho y probado end-to-end — reconcilia contra Efí Pay (no Mercado Pago, el stub viejo quedó del diseño original pre-pivot) cada 30s, publica a `mqtt:outbound` igual que `POST /sessions`. Ver sección propia.
6. ~~Implementar `billing-worker`~~ ✅ hecho y probado end-to-end — suscripciones, facturas, suspensión/reactivación real de licencias. Falta la integración con Preapproval de MP (bloqueada, igual que el resto de lo que necesita la cuenta developer).
7. ~~Panel admin (Next.js): login, empresas, api-keys, devices, suscripción y facturación~~ ✅ hecho, incluidas las vistas de `empresa_admin`/`operador` (portal self-service, `/mi-empresa`) — falta WebSocket en vivo (hoy refresca con polling).
8. ~~CA propia + enrolamiento con certificados (§6)~~ ✅ hecho y probado end-to-end — `device-agent` genera su keypair, se enrola con código de emparejamiento, y se conecta a EMQX por **mTLS real** (verificado con la API de clientes de EMQX). El modo manual (`SIM_EMPRESA_ID`/`SIM_DEVICE_ID`, sin cert) se mantiene como atajo.
9. ~~Firmware real en la Pi: reemplazar `device-agent/app/display.py` y `actuators.py` por los drivers de GPIO/SPI~~ ✅ confirmado funcionando end-to-end en la Pi física (ver sección propia).
10. ~~Endpoint para que un `super_admin` cree más `empresa_admin`/`operador`~~ ✅ hecho — `POST /companies/{id}/users`, sección "Accesos" en el detalle de empresa (no incluye crear más `super_admin`, eso sigue siendo solo `POST /auth/bootstrap-superadmin`, gateado y de un solo uso a propósito).
11. ACL por certificado en EMQX (hoy cualquier cliente autenticado por mTLS puede publicar/suscribir cualquier topic — falta restringir cada cert a los topics de su propio `device_id`, usando el `cn` que ya expone la API de EMQX).

## Lecciones de la implementación (por si tocás la migración)

Documentadas en detalle como comentarios en `alembic/versions/0001_initial_schema.py`, resumen rápido:

- **TimescaleDB no permite compresión + RLS en la misma hypertable.** `usage_events` queda sin compresión automática a propósito (RLS no es negociable).
- **`SET LOCAL` no acepta parámetros bindeados en Postgres** — hay que usar `set_config(nombre, valor, true)`.
- **Un GUC personalizado seteado con `is_local=true` no vuelve a `NULL` al terminar la transacción, vuelve a `''`** (string vacío). Con pooling de conexiones esto rompe cualquier `::uuid` cast si no se envuelve en `NULLIF(..., '')`.
- **Un rol superuser siempre bypassea RLS**, sin importar `FORCE ROW LEVEL SECURITY`. De ahí la separación en dos roles de DB (ver arriba).
- **`passlib` (sin mantenimiento desde 2020) rompe con `bcrypt` ≥ 4.1** en su propio self-test interno (`ValueError: password cannot be longer than 72 bytes`, incluso con passwords cortos). Se usa `bcrypt` directo (`app/core/security.py`), sin passlib.
- **En `gmqtt`, `on_connect`/`on_disconnect` se llaman de forma síncrona (nunca con `await`)** — si se definen como `async def`, gmqtt crea la coroutine y nunca la ejecuta (`RuntimeWarning: coroutine ... was never awaited`, sin error visible). Solo `on_message` soporta ser coroutine.
- **Docker Compose valida `${VAR:?mensaje}` para TODOS los servicios del compose, aunque estén detrás de un `profile` inactivo.** `device-agent` usaba esa sintaxis para exigir `SIM_EMPRESA_ID`/`SIM_DEVICE_ID` y rompía `docker compose up` de todo lo demás. Se usa `${VAR:-}` (default vacío) + validación propia en `app/config.py`.
- **El formato del payload de un topic MQTT es un contrato que hay que fijar una sola vez.** `device-agent` publicaba `status` como JSON (`{"estado": "idle"}`) pero `mqtt-bridge` esperaba un string plano — se estandarizó todo a JSON, igual que `sessions`/`commands`/`license`.
- **Un `celery worker` solo consume la cola `celery` por default.** `celery_app.py` en `payments-worker`/`billing-worker` enruta las tareas a colas propias (`payments`, `billing`) vía `task_routes`, pero el `command` en `docker-compose.yml` nunca decía `-Q payments`/`-Q billing` — las tareas quedaban encoladas para siempre, sin error visible (ni el beat ni un `.delay()` fallan, simplemente nadie las levanta). Se nota corriendo `celery -A app.celery_app call <tarea>` y viendo que nunca aparece en los logs del worker.
- **"Chequear si existe, después insertar" no es atómico entre procesos.** `billing-worker` generaba `platform_invoices` con un `SELECT` seguido de un `INSERT` — dos corridas concurrentes (pasa fácil con un beat superpuesto a un trigger manual) pasan el `SELECT` las dos antes de que cualquiera haga el `INSERT`, duplicando la factura. Se reprodujo en pruebas reales. Solución: constraint único (`empresa_id`, `periodo`, migración 0004) + `INSERT ... ON CONFLICT DO NOTHING`, atómico de verdad a nivel DB.
- **`platform_invoices` no tenía columna de fecha de creación** en el schema original del doc — sin eso es imposible calcular hace cuántos días una factura quedó vencida. Se agregó `creado_at` (migración 0003) antes de poder implementar el ciclo de gracia.
- **`uvicorn --reload-exclude '.venv/*'` no excluye nada anidado varios niveles adentro de `.venv`** en la práctica — cuando `uv sync` regenera el venv dentro del bind-mount (ej. al agregar una dependencia), `WatchFiles` detecta miles de archivos "cambiados" de golpe y el proceso entra en un loop de reinicios que lo tira. Se cambió a `--reload-dir app`, que limita el watcher al código fuente en vez de intentar excluir todo lo demás.
- **Montar un volumen propio directo en `/opt/emqx/etc/certs` pisa los certs default que EMQX trae para OTROS listeners** (ej. `wss:default` usa `etc/certs/key.pem` por default) — el container no arranca (`no_cert`). Se monta en una subcarpeta (`/opt/emqx/etc/certs/platform`) y el listener SSL propio apunta ahí explícitamente, sin tocar los defaults de los demás listeners.
- **La clave privada del cert de servidor de EMQX no puede quedar en 0600 como la de la CA** — EMQX corre con otro UID dentro de su propio container y no puede leer un archivo 0600 escrito por `api-core` (que corre como root) en el volumen compartido. Se relajó a 0644 solo para esa clave (la de servidor, no la de la CA raíz, que sí se queda en 0600).
- **El LWT no alcanza para detectar un dispositivo "colgado".** Solo dispara si el broker detecta una desconexión TCP; un proceso trabado con el socket todavía vivo (o un keepalive largo) nunca lo activa, así que sin nada más ese device queda `idle`/`active` en la DB para siempre. Se agregó un barrido periódico en `mqtt-bridge` (`app/offline_sweep.py`) como red de seguridad, independiente del LWT.
- **`Adafruit-Blinka` y `gpiozero` no fallan al importar en una máquina sin GPIO real — fallan recién al intentar USAR un pin/SPI.** `import board` anda bien en cualquier Linux (detecta "GENERIC_LINUX_PC"); el error (`AttributeError`/`BadPinFactory`) sale al pedir `board.D24` o crear un `OutputDevice`. El fallback a consola en `display.py`/`actuators.py` está armado alrededor de ESE momento, no del import — probado de verdad corriendo el container con `DISPLAY_DRIVER=ili9341`/`ACTUATOR_DRIVER=gpio` forzado en el dev server (sin hardware): loguea el warning con traceback completo y sigue funcionando en modo consola, no se cae.
- **Un `time.sleep()` en una función `async` bloquea el loop entero, no solo esa tarea.** `actuators.emit_pulses` necesita una duración real por pulso en hardware (para que la placa de la máquina lo detecte) — se hizo `async` y usa `asyncio.sleep()` en vez de `time.sleep()`, para no congelar el heartbeat/MQTT del resto del proceso mientras dura la secuencia de pulsos.
- **Sin pantalla física para probar, `scripts/render_preview.py` (simula el objeto `_device` y guarda cada pantalla como PNG) encontró un bug real igual.** El panel blanco del QR se dibujaba encima del título "Escaneá para pagar" — el layout compartido (`_header`, título fijo en y=40) no dejaba suficiente margen antes de que empezara el panel en y=48. Se verificó con las coordenadas reales (`draw.textbbox`), no a ojo — la corrección deja 10px de margen real entre el texto y el panel.
- **`DEVICE_DATA_DIR` default (`/data/device`) solo tiene sentido en Docker** (ahí existe el volumen montado y el proceso corre como root) — **en la Pi real, corriendo como usuario normal vía systemd, `mkdir /data` tira `PermissionError`.** Encontrado en el primer arranque real en hardware (no se podía haber visto en ningún test del dev server, que siempre corre en Docker). `bootstrap-pi.sh` ahora escribe `DEVICE_DATA_DIR=<ruta absoluta de device-agent>/data` en el `.env`, dentro del home del usuario, sin permisos especiales.
- **`systemctl mask` pisa el archivo de unit real si ya existía en `/etc/systemd/system/`** — no lo mueve a otro lado, lo reemplaza con un symlink a `/dev/null`. Un `systemctl unmask` posterior borra ese symlink, pero el contenido original (lo que había escrito `bootstrap-pi.sh` con `sudo tee`) ya se había perdido en el momento del mask — hay que volver a generarlo (re-correr `bootstrap-pi.sh`), no alcanza con desenmascarar.
- **`structlog.configure(processors=[JSONRenderer()])` sin `format_exc_info` antes en la cadena descarta el traceback de `exc_info=True`** — lo serializa como el booleano literal `true`, no como el texto del error. Pasó desapercibido toda la sesión porque los `exc_info=True` que importaban ocurrían a nivel de import (antes de que `configure()` corriera, así que usaban la config default de structlog, que sí formatea bien) — recién se notó en la Pi real, con el primer error post-`configure()` que hacía falta diagnosticar de verdad. Estaba en los 6 servicios (mismo patrón copiado); se agregó `structlog.processors.format_exc_info` a todos.
- **`RPi.GPIO`/`lgpio` no vienen instalados por default ni con `Adafruit-Blinka` ni con `gpiozero`** — los dos hacen fallback a través de varios backends y terminan sin ninguno real (`RuntimeError: platform library 'RPi' was not found`, o el `NativeFactory` experimental de gpiozero). Se agregó `rpi-gpio` a las dependencias, condicionado por `platform_machine` (`aarch64`/`armv7l`) para que no se instale ni intente compilar en x86_64 (VPS/dev server).
- **`adafruit_rgb_display.rgb.Display` nunca ajusta `self.width`/`self.height` según la rotación** — quedan siempre en las dimensiones nativas del panel (240x320 acá). Lo que hace `.image()` es rotar la imagen que se le pasa (`img.rotate(rotation, expand=True)`) y **recién ahí** validar el tamaño contra esas dimensiones nativas — armar el canvas ya en 240x320 (en vez de 320x240, lo que necesita para encajar después de rotar 90°) tira `ValueError: Image must not exceed dimensions of display`. `_content_size()` en `display.py` calcula el tamaño correcto según la rotación.
- **El driver de kernel del fabricante (`goodtft/LCD-show`, `dtoverlay=tft9341`) y el driver userspace de este firmware no pueden convivir** — pelean por el mismo SPI/GPIO desde dos capas distintas del sistema. Sirvió como diagnóstico real, igual: prendiéndolo momentáneamente se confirmó que el hardware/cableado estaban sanos (si el driver del fabricante muestra contenido, el problema no es la placa ni la conexión), antes de seguir buscando la causa en el código.
- **El pinout DC/RST de esta placa NO es el más común en tutoriales genéricos de ILI9341** (que suelen usar GPIO24/25) — esta es GPIO22/27. Se confirmó decodificando con `dtc` el overlay que trae el propio driver del fabricante (`dtc -I dtb -O dts tft9341-overlay.dtb`, buscando `dc-gpios`/`reset-gpios` — codificados como enteros hexadecimales de GPIO, ej. `0x16` = GPIO22) y cruzándolo contra la tabla de pines del manual oficial (que coincidió exacto). Con hardware de terceros sin datasheet propio, el overlay del fabricante — si existe — es más confiable que cualquier convención "estándar" asumida.
- **Dos módulos con defaults de pin GPIO elegidos por separado pueden pisarse sin ningún error.** `actuators.py` tenía `COIN_PIN=27` por default — el MISMO GPIO27 que `display.py` usa como `DISPLAY_RST_PIN`. `gpiozero.OutputDevice(27)` reclama el pin y lo deja en LOW al construirse (su estado "off" inicial), lo que sostiene la línea de RESET del panel permanentemente activa sin importar la secuencia de init que se mande después — y ninguna de las dos librerías (`gpiozero`, `digitalio`/Blinka) lanza un error al reclamar el mismo GPIO desde dos objetos distintos en el mismo proceso, así que no hay ninguna excepción que lo delate. Encaja exacto con el síntoma de toda esta sesión: cero errores de Python, hardware confirmado sano por separado, y pantalla en blanco pase lo que pase con el init. Corregido moviendo `COIN_PIN` a GPIO23. Lección: con GPIO, revisar TODOS los defaults de pin del proyecto juntos, no módulo por módulo — un choque así no aparece en ningún log.
- **Correr el mismo firmware dos veces a la vez (systemd de fondo + manual por SSH) no tira ningún error** — ambos procesos abren `/dev/spidev0.0` sin problema (el kernel no impone exclusividad ahí) y ambos escriben a la pantalla física, alternando quién gana cada frame. Se vio como "dos códigos de emparejamiento distintos parpadeando" — cada proceso hizo su propio enrolamiento por separado. Antes de asumir un bug de rendering, chequear `systemctl status <servicio>` cuando además se está corriendo el mismo proceso a mano.
- **Abrir un puerto en `ufw` no alcanza si el VPS tiene un firewall de red del proveedor aparte.** MQTT (1883/8883) devolvía `ConnectionRefusedError` desde la Pi aunque `ufw allow` ya estaba puesto y el broker respondía perfecto probado desde el propio VPS (`curl`/`openssl s_client` a `localhost` Y a la IP pública, ambos exitosos) — esa prueba "exitosa" desde el propio VPS no valida alcanzabilidad real desde una red externa. La causa real era el firewall de red de Contabo (una capa completamente aparte del `ufw` del sistema operativo, configurada desde su panel web, no desde la terminal). Con proveedores que ofrecen firewall de red además del de SO, hay que abrir el puerto en los DOS lugares.
- **Un cert de servidor TLS sin la IP pública en el SAN falla la verificación desde cualquier cliente que conecte por esa IP literal**, aunque el cert ande perfecto para tráfico interno (`openssl s_client` contra `localhost`/el hostname del container funciona sin problema — por eso este bug sobrevivió sin notarse). `ensure_emqx_server_cert()` en `services/api-core/app/ca.py` solo firmaba `DNSName("emqx")`/`DNSName("localhost")`, pensado para tráfico dentro del docker network — nunca se probó un cliente real conectando por IP hasta que la Pi lo hizo. Python's `ssl` exige que la IP de conexión matchee un SAN `IPAddress` explícito (no basta con un `DNSName`, ni siquiera con `CN`). Se agregó `EMQX_PUBLIC_HOST` (env var) al SAN — sirve tanto para una IP (agregada como `IPAddress`) como para un dominio real futuro (agregada como `DNSName`).
- **`get_admin_db` (api-core) NO envuelve en `session.begin()` — el caller controla la transacción a mano, y acceder a atributos de un objeto DESPUÉS de `db.commit()` no es seguro ahí.** Pasó dos veces seguidas con el mismo síntoma (`sqlalchemy.exc.InvalidRequestError: Could not refresh instance`, en `create_company_pricing_plan` primero): `expire_on_commit=True` por default hace que SQLAlchemy quiera re-consultar el objeto solo en el próximo acceso a un atributo, y esa ruta async con `get_admin_db` no la soporta bien. La regla que quedó: armar la respuesta (o cualquier lectura de atributos) ANTES de `commit()`, nunca después — se aplicó también en `POST /checkout/{qr_token}/pay`, la segunda vez que se estuvo por repetir el mismo error.
- **El modelo de roles (`super_admin`/`empresa_admin`/`operador`) y `User.empresa_id` ya estaban en el schema desde la migración inicial — nunca se conectaron a ningún flujo real.** `POST /auth/login` YA era genérico (arma el JWT con lo que sea que tenga el usuario encontrado, sin importar el rol) desde el día uno; lo único que faltaba para el portal self-service de cada empresa era crear usuarios `empresa_admin` de verdad y un dependency que lea `empresa_id` del JWT en vez de un `X-API-Key` o un id en la URL (`require_empresa_user`, calcado de `get_current_empresa_id`). Vale la pena revisar qué más quedó "pensado pero no conectado" en el schema antes de asumir que hace falta diseñarlo de cero.
- **`mapped_column(nullable=True)` sin `DateTime(timezone=True)` explícito crea una columna NAIVE** (`mp_connected_at` ya tenía este patrón, copiado sin darse cuenta al agregar `efipay_configured_at`) — asyncpg rechaza de plano mezclar un valor `datetime.now(UTC)` (tz-aware) contra una columna así: `DataError: can't subtract offset-naive and offset-aware datetimes`. `TimestampMixin.created_at` sí lo tiene bien (`DateTime(timezone=True), server_default=func.now()`) — cualquier columna de fecha nueva tiene que copiar ESE patrón, no uno de los campos `mp_*` viejos (nunca ejercitados en la práctica porque el Connect de Mercado Pago sigue bloqueado, así que el bug durmió ahí sin que nadie lo notara).
- **Cifrar un secreto por empresa (Efí Pay) en vez de hashearlo (como las API keys propias) es una decisión distinta, no un detalle de implementación** — una API key la genera la plataforma y solo necesita compararse (hash de un solo sentido alcanza), pero un client_secret de un tercero hay que poder RECUPERARLO para llamar a su API en cada pago. Fernet (`cryptography`, ya dependencia transitiva vía `python-jose[cryptography]`, agregada acá como dependencia directa) resuelve esto simple — pero implica que la seguridad ahora depende enteramente de `APP_ENCRYPTION_KEY`: perderla o rotarla vuelve irrecuperable todo lo ya cifrado.
- **Cuando la clave de verificación de un webhook depende de a quién pertenece el request, hay que resolver esa identidad ANTES de poder validar la firma — invierte el orden "obvio".** El patrón típico es "validar firma primero, todo lo demás después" (rechazar rápido lo no auténtico); con un token de webhook único global eso funcionaba. En cuanto el token pasó a ser por empresa, hubo que parsear el body y buscar la `PaymentSession` (para saber la empresa) ANTES de poder siquiera calcular el HMAC esperado — el webhook de Efí Pay en `app/api/v1/webhooks.py` quedó con ese orden invertido a propósito, documentado en el docstring para que no se "corrija" de vuelta sin pensarlo.
- **Probar un endpoint `Depends(get_tenant_db)`/`get_admin_db` llamando a la función directo con `async for db in get_x(): ...; break` NO reproduce cómo FastAPI maneja esa dependency.** `get_tenant_db` envuelve el yield en `async with session.begin()` — el commit real pasa en el `__aexit__`, que solo corre cuando el generator se cierra bien. Un `break` adentro del `async for` abandona el generator sin cerrarlo, así que cualquier escritura hecha después del primer `yield` nunca se commitea, aunque la función devuelva el objeto creado sin ningún error (encontrado probando `POST /me/enrollments/link`: el `Device` se creaba bien, pero el `DeviceEnrollment` relacionado nunca pasaba a `estado=emitido`). La forma de probarlo que sí refleja el comportamiento real: `gen.__anext__()` para entrar, correr la función, `gen.__anext__()` de nuevo (esperando `StopAsyncIteration`) para salir — eso sí dispara el commit, igual que hace FastAPI en cada request real.
- **`nmcli device wifi hotspot` NO usa `192.168.4.1`** — ese es el default clásico de tutoriales genéricos de Raspberry Pi armados a mano con `hostapd`+`dnsmasq`. El método `ipv4` "shared" de NetworkManager (el que arma ese comando de nmcli por abajo) tiene su propio default, `10.42.0.1`, documentado pero fácil de asumir mal si se viene de esos tutoriales. `app/wifi_portal/__main__.py` mostraba en pantalla una URL fija que nunca coincidía con la IP real — el hotspot arrancaba perfecto, pero esa URL no respondía nada. Corregido consultando la IP real después de levantar el hotspot (`nmcli -g IP4.ADDRESS device show wlan0`, `nm.get_hotspot_ip()`) en vez de asumir cualquiera de los dos valores fijos.
- **Un webhook que "no se dispara todavía" y un webhook que "nunca se va a disparar con estas credenciales" se ven exactamente igual hasta que se mide.** `webhooks_log` en cero se interpretó varias sesiones seguidas como "puede ser sandbox, puede ser que falte algo, ya va a andar en producción" — hasta que se encontraron dos pagos de prueba genuinamente aprobados (confirmado contra la API real de Efí Pay) que nunca le habían llegado al dispositivo. Ahí quedó claro que no alcanzaba con seguir esperando: hacía falta un camino que NO dependiera del webhook en absoluto (`payments-worker`, reconciliación activa cada 30s) — tratar "todavía no pasó" como sinónimo de "va a pasar" retrasó la solución real varias sesiones.

## Estructura del repo

```
plataforma-qr/
├── docs/arquitectura-plataforma-pagos-qr.md
├── docker-compose.yml
├── .env.example
├── infra/
│   └── postgres/init/
│       ├── 00-extensions.sql     # timescaledb, uuid-ossp, pgcrypto
│       └── 01-app-role.sh        # crea el rol app_service (runtime, sin privilegios especiales)
├── device-agent/                 # firmware — modo consola hoy, real cuando llegue la Pi
│   └── app/
│       ├── main.py
│       ├── state_machine.py       # IDLE/PAID/ACTIVE/COMPLETED/SUSPENDIDO...
│       ├── mqtt_client.py         # LWT, heartbeat, subscribe sessions/commands/license
│       ├── display.py             # stand-in de consola — reemplazar por driver SPI real
│       └── actuators.py           # stand-in de consola — reemplazar por RPi.GPIO real
├── panel-admin/                  # Next.js — login, dashboard, dispositivos, empresas, facturación
│   ├── app/
│   │   ├── login/
│   │   ├── dashboard/
│   │   ├── devices/                # vista global cross-empresa
│   │   └── companies/[id]/          # conexión de dispositivos + suscripción/facturas
│   ├── components/
│   │   ├── SubscriptionBadge.tsx    # estado real de la suscripción, en el listado
│   │   └── ProximoCobroCell.tsx
│   └── lib/
│       ├── api.ts                 # fetch wrapper — arma la URL de la API sin hardcodear host
│       └── auth.ts                # token JWT en localStorage
├── checkout-web/                 # Next.js — página pública que ve el cliente final al escanear el QR
│   ├── app/
│   │   └── [token]/page.tsx       # única página real — todo sale del qr_token de la URL
│   └── lib/
│       └── api.ts                 # sin auth — el qr_token es la autorización
└── services/
    ├── api-core/                 # FastAPI — REST + auth + multi-tenancy
    │   ├── app/
    │   │   ├── billing_helpers.py  # ensure_device_license — compartido entre altas de device
    │   │   ├── mqtt_outbound.py    # publish al canal Redis "mqtt:outbound"
    │   │   └── api/v1/
    │   │       ├── auth.py          # JWT: /auth/login, /auth/bootstrap-superadmin
    │   │       ├── admin.py         # GET /admin/devices — vista cross-tenant para el panel
    │   │       ├── sessions.py      # POST /sessions — bloquea si el device_license está suspendido
    │   │       ├── subscription_plans.py
    │   │       └── companies.py     # incluye /subscription, /invoices, /invoices/{id}/pay
    │   ├── alembic/                # 0001 esquema+RLS, 0002 users nullable, 0003 invoices.creado_at,
    │   │                           # 0004 unique(empresa_id, periodo) — ver "Lecciones" más abajo
    │   └── tests/
    ├── mqtt-bridge/               # puente EMQX <-> Postgres/Redis (funcional)
    │   └── app/
    │       ├── handlers.py         # heartbeat/status/telemetry -> devices
    │       └── outbound.py         # Redis "mqtt:outbound" -> MQTT (para payments/billing-worker)
    ├── payments-worker/           # Celery beat cada 30s — reconcilia pagos de Efí Pay
    └── billing-worker/            # funcional — Celery beat diario, ciclo de facturación real
        └── app/
            ├── db.py                # conexión con bypass admin (cross-tenant, mismo patrón que api-core)
            ├── outbound.py          # mismo canal Redis "mqtt:outbound"
            └── tasks.py             # run_billing_cycle: generar/vencer facturas, suspender/reactivar
```
