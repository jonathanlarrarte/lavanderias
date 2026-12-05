# Módulos de la aplicación — inventario para rediseño de UI/UX

Catálogo de todas las pantallas y componentes visuales del proyecto, tal como están **hoy**, para usar como insumo al rediseñar con Claude Design. No describe arquitectura de backend salvo lo mínimo para entender qué datos maneja cada pantalla.

> Generado 2026-10-27. Las contraseñas/claves mostradas "una sola vez" y los flujos de confirmación escritos acá son contratos funcionales — conviene preservarlos en el rediseño, no son solo estética.

---

## 1. Mapa general

Son **3 superficies visuales** distintas, hoy con el mismo lenguaje visual (tema oscuro "nebula"), más la pantalla física del dispositivo (otro medio por completo):

| App | Quién la usa | Para qué |
|---|---|---|
| `panel-admin` | `super_admin` (dueño de la plataforma) y `empresa_admin`/`operador` (dueño de cada negocio cliente) | Dar de alta empresas y dispositivos, cobrar, configurar, monitorear |
| `checkout-web` | Cliente final anónimo (sin login) | Pagar una sesión al escanear el QR de una máquina |
| Pantalla del dispositivo (`device-agent`) | Nadie "usa" esto — lo mira el cliente parado frente a la máquina | Mostrar QR, estado, countdown del ciclo |
| Portal WiFi del dispositivo | Quien instala el hardware | Configurar la red WiFi del dispositivo la primera vez |

El sistema de **rubros** (lavandería / arcades / masajes / otro, agregado recién) ya empieza a romper la regla de "una sola UI para todo tipo de dispositivo" — hay una spec de diseño propia para lavandería en `LEEME.md` (raíz del repo) pensada para extenderse rubro por rubro. Ver sección 6.

---

## 2. `panel-admin` — pantallas

### 2.1 `/login` (público)
Form centrado (email + password) en una `Card`, logo "QR Pagos". Redirige a `/dashboard` si es `super_admin`, a `/mi-empresa` si es `empresa_admin`/`operador`. Error inline si falla.

### 2.2 `/dashboard` (solo `super_admin`)
- 4 KPI cards: Empresas, Dispositivos en línea, Necesitan atención, Ingresos de la plataforma (este último hoy es un placeholder "—", pendiente de billing real).
- Gráfico de barras simple "Dispositivos por estado" (active/idle/offline/maintenance/suspendido), hecho con divs de altura proporcional — no una librería de charts.
- Panel "Alertas": devices offline ordenados por antigüedad + empresas sin ningún dispositivo, cada uno linkea a `/companies/{id}`.
- Panel "Transacciones recientes": vacío, con mensaje explicando que falta el endpoint todavía.

### 2.3 `/devices` (solo `super_admin`)
Tabla global de **todos** los dispositivos de **todas** las empresas.
- Filtros: buscador de texto (ID/empresa/ubicación), select de empresa, pills de estado (Todos/Activo/En espera/Offline/Suspendido).
- Agrupado por empresa, cada grupo colapsable (persiste colapso en localStorage); header de grupo: nombre + "online/total" + link a la empresa.
- Filas: ID corto, tipo, ubicación, punto de conectividad, badge de estado, último heartbeat relativo.
- Estados vacíos distintos: "sin devices" vs. "sin coincidencias con el filtro".

### 2.4 `/companies` (solo `super_admin`)
- Form de alta de empresa: Nombre, NIT, email del admin (crea su primer usuario), Ambiente (prueba/producción), **Rubro** (lavandería/arcades/masajes/otro — fija para siempre qué tipo de dispositivo puede dar de alta), credenciales de Efí Pay opcionales (colapsable).
- Al crear, muestra la contraseña temporal del admin **una sola vez**.
- Tabla de empresas: nombre+NIT, Ambiente (badge), **Rubro (select editable inline, para corregir)**, cantidad de dispositivos, Efí Pay (configurada/sin cargar), estado de suscripción, próximo cobro, botón "Gestionar".

### 2.5 `/companies/[id]` (solo `super_admin`) — el detalle más denso de todo el panel
Encabezado: nombre + NIT, toggle Ambiente prueba/producción.

- **Accesos**: lista de usuarios de la empresa. Por cada uno: email, badge de rol, y 3 acciones — **Editar** (form inline email+rol), **Resetear contraseña** (genera una nueva, se muestra una vez), **Eliminar** (modal "escribí el email para confirmar"). Botón para crear un acceso nuevo (email + rol).
- **Efí Pay**: badge Configurada/Sin cargar + form colapsable de 4 campos (client_id, client_secret, webhook_token, office_id — los 2 secrets son inputs tipo password). Dejar un campo vacío no borra lo ya guardado.
- **Paso 1 — API key**: genera una key (se revela una sola vez), lista las existentes con badge Activa/Revocada.
- **Paso 2 — Vincular dispositivo**: form por código de emparejamiento (6 dígitos que muestra el device físico) + **Tipo** (recién restringido: solo aparece si el rubro de la empresa admite más de un tipo; si no, se infiere solo) + Nombre/ubicación. Atajo colapsable "Registrar sin certificado" (mismo form, sin dispositivo real detrás — para probar sin hardware).
- **Paso 3 — Conectar**: una card por dispositivo, acordeón con:
  - Comando docker del simulador (si está offline) o "ya conectado".
  - Config de pulso/pausa del coin-in (ms).
  - Planes de precio del dispositivo (nombre, modalidad tiempo/intentos, valor, precio — alta y borrado).
  - Eliminar dispositivo (modal "pegá el ID para confirmar").
- **Actividad**: KPIs (ingresos, exitosas, no aprobadas) + desglose por dispositivo.
- **Suscripción y facturación**: si no hay suscripción activa, crear un plan (nombre/$mes/máx. dispositivos) o asignar uno existente; si hay, muestra el plan activo + lista de facturas con botón "Marcar pagada".
- **Zona de peligro**: eliminar la empresa completa (modal "escribí el nombre para confirmar").

### 2.6 `/lab` (solo `super_admin`)
Apunta al dispositivo de laboratorio real (empresa fija de pruebas). Por cada uno: selector de plan de precio + botón "Generar sesión de prueba" que dispara un QR **real** en la pantalla física del dispositivo y devuelve un link de checkout real (no mock) — para probar el flujo end-to-end sin arriesgar un dispositivo de un cliente.

### 2.7 `/mi-empresa` (portal self-service — `empresa_admin`/`operador`)
- Badge de ambiente + contador "X/Y dispositivos usados" (según el plan contratado).
- 6 KPIs: ingresos totales, transacciones exitosas, no aprobadas, dispositivos (online/total), sesiones, pendientes.
- "Vincular un dispositivo": mismo patrón que en el panel de super-admin (código de 6 dígitos + Tipo restringido por rubro + nombre/ubicación), con atajo "Registrar sin certificado". Bloqueado si no hay plan activo o si se llegó al tope de dispositivos.
- "Tus dispositivos": grilla de `DeviceVisualCard` (ver 2.8) — clic abre un modal con config de pulso, planes de precio del dispositivo y botón eliminar.

### 2.8 `DeviceVisualCard` + `LaundryMachineIcon`
La pieza que se rediseñó en esta conversación. Tarjeta con ilustración SVG animada según tipo+estado del dispositivo:
- Lavadora/secadora (rubro lavandería): ilustración detallada siguiendo la spec de `LEEME.md` — 4 estados (libre/en uso/suspendida/sin conexión), tambor que gira, burbujas o vapor, LED, badge de conectividad. Paleta **clara** (agua/coral) propia, distinta al resto del panel.
- Resto de los rubros (arcades/masajes/otro): ícono genérico — aro con glow + respiración, en la paleta oscura del panel.

### 2.9 `/docs` (solo `super_admin`)
No es un módulo funcional — es el manual técnico interno (auth, MQTT, RLS, flujos, infra, hardware/GPIO) en una página con nav lateral por anchors, tipografía monoespaciada. Útil como referencia, no como superficie a rediseñar.

### 2.10 Componentes compartidos de `panel-admin`
- **`AppShell`**: layout raíz — sidebar + header (title/subtitle) + área scrolleable.
- **`Sidebar`**: nav distinta según rol (super_admin ve Dashboard/Dispositivos/Empresas/Lab/Docs; empresa ve solo "Mi empresa"), badge de rol (SA/EA/OP), indicador de salud de la API (polling cada 20s), botón Salir.
- **`AuthGuard`**: redirige a `/login` sin token, o al home del rol si no tiene permiso para esa ruta.
- **`ConnectivityDot`**: punto+texto "Conectado"/"Desconectado" — concepto separado a propósito de `DeviceStatusBadge` (uno es conectividad de red, el otro es estado de negocio: idle/active/suspendido/etc.).
- **`DeviceStatusBadge`**: badge para `DeviceEstado`.
- **`DevicePulseConfig`**: 2 inputs numéricos (pulso/pausa en ms del coin-in).
- **`SubscriptionBadge`** / **`ProximoCobroCell`**: celdas de tabla con su propio fetch de la suscripción de cada empresa.
- **`ConfirmDeleteDialog`**: modal "escribí X para confirmar" — patrón reusado en 5 lugares (empresa, dispositivo ×2, acceso de usuario). Cualquier delete nuevo debería usar el mismo patrón.
- **`ui/Badge`**: 3 variantes — accent (violeta, con glow), neutral, outline (rojo, para alertas).
- **`ui/Button`**: 3 variantes — primary, secondary, danger.
- **`ui/Card`**: fondo `bg-surface` translúcido + blur + sombra.
- **`ui/Input`**: mismo lenguaje de borde/blur que Card.

---

## 3. `checkout-web` — pantallas

Flujo público, sin login, de una sola sesión — el cliente final llega acá escaneando un QR físico.

### 3.1 `/[token]` — checkout
Pantalla de pago de una sesión ya armada (QR fijo del dispositivo o uno generado desde el storefront). Estados:
- Cargando.
- No encontrado / error genérico.
- Pagado: confirmación "¡Listo!".
- Vencido: código expiró, pedir uno nuevo.
- Ya usado: sesión no disponible para pago.
- Pendiente (el caso normal): empresa + tipo de dispositivo + ubicación, countdown, nombre del plan, precio grande, botón "Pagar" → redirige a la pasarela o resuelve en el momento (hoy en modo pruebas).

### 3.2 `/d/[deviceId]` — storefront
Cuando el QR apunta al dispositivo (no a una sesión ya armada): lista los planes de precio disponibles de ESE dispositivo como opciones seleccionables (nombre, modalidad, precio), aviso si el dispositivo está offline, botón "Continuar" que arma el checkout y redirige a `/[token]`.

### 3.3 Componentes de `checkout-web`
- **`NebulaBackground`**: fondo decorativo animado (3 blobs radiales violeta/celeste/rosa) — visualmente idéntico al de referencia que "debería" compartirse con panel-admin pero está duplicado como componente propio, no es un paquete compartido.
- **`Shell`**: layout centrado simple (wordmark "QR Pagos" + children), sin sidebar — tiene sentido, es un flujo de una sola pantalla.
- **`ui/Badge`, `ui/Button`, `ui/Card`**: casi idénticos a los de panel-admin; `Button` acá solo tiene primary/secondary (no hay acciones destructivas en este flujo).

---

## 4. Pantalla física del dispositivo (`device-agent`)

Otro medio por completo — no es HTML, es un render a una pantalla SPI real de la Raspberry Pi (o consola, en el simulador). Documentado acá solo para que quede completo el inventario, **no** es candidato directo a "rediseñar en Claude Design" salvo que se decida portar su lenguaje visual.

Estados (`app/display.py`): idle, mostrar QR, countdown del ciclo, error, offline, suspendido, código de emparejamiento, setup de WiFi.

### Portal cautivo de WiFi (`device-agent/app/wifi_portal`)
Página HTML mínima servida por el propio dispositivo la primera vez que se conecta: lista de redes detectadas + form SSID/password. Sin estilo propio relevante, es utilitaria.

---

## 5. Paleta/tema actual (línea base para comparar contra lo nuevo)

`panel-admin` y `checkout-web` comparten el **mismo** lenguaje visual "nebula":
- Fondo `#0a0b14`, texto `#eceafc`.
- Acentos: violeta `#a78bfa`, celeste `#38bdf8`.
- Tarjetas "glass": `bg-surface` translúcido + blur + glow sutil.
- Tipografía: una display (títulos) + una sans (cuerpo) vía Google Fonts (Inter/Space Grotesk en checkout-web).

La única pieza que ya rompe con esto es `LaundryMachineIcon` (paleta clara agua/coral de `LEEME.md`), conviviendo dentro de una card oscura — es la semilla del problema que el rediseño probablemente tiene que resolver: ¿el tema oscuro queda como "panel de operación" y cada rubro trae su propia paleta clara solo en sus ilustraciones? ¿O se migra todo a un sistema nuevo?

---

## 6. Ya existe una spec de diseño nueva (parcial)

`LEEME.md` en la raíz del repo documenta tokens de color, tipografía (Bricolage Grotesque + Plus Jakarta Sans), forma/espacio, y el sistema completo de "máquinas animadas" (SVG + estados) pensado originalmente para una app de cliente final de lavandería con pantallas de Inicio/Ciclo en curso/Registro/Sin conexión — hoy solo la pieza de ilustración de máquina se portó a `panel-admin` (`LaundryMachineIcon`). Vale la pena leerlo antes de rediseñar, tanto por los tokens ya validados como por lo que describe y **todavía no se construyó** (sección "Pendiente por diseñar" del propio doc).

---

## 7. Qué es contrato funcional (no tocar la lógica, solo la piel)

Para no romper nada al rediseñar:
- Los 3 flujos de "mostrar una vez y no se puede recuperar" (contraseña de empresa, contraseña de usuario, API key, reset de contraseña) — son de un solo uso por diseño del backend, no decorativo.
- Los modales "escribí X para confirmar" antes de borrar (empresa, dispositivo, usuario) — el backend revalida el mismo texto, no es solo fricción de UI.
- El selector de Tipo de dispositivo que aparece/desaparece según el rubro de la empresa — restringido también en el backend (un tipo inválido para el rubro se rechaza con 400).
- `checkout-web` no tiene sesión — toda la autorización vive en el token de la URL.
