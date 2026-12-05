# lavanderia-qr — spec inicial

Documento base para el proyecto nuevo (repo separado, nombre acordado `lavanderia-qr`), construido como copia de `plataforma-qr` y simplificado a un solo rubro. Describe los cambios que pidió el cliente sobre el modelo actual, con recomendaciones marcadas donde hizo falta llenar un vacío de diseño — todas abiertas a corrección.

## 1. Qué cambia respecto a `plataforma-qr`

| Tema | Hoy (`plataforma-qr`) | Nuevo (`lavanderia-qr`) |
|---|---|---|
| Rubros | Multi-rubro (masajes/arcades/lavandería/otro) | Un solo rubro: lavandería |
| Pulso del relé | Pulso breve (100ms–1s) simulando un acceptor de monedas — la máquina corre con su propio temporizador | El pulso **dura exactamente lo mismo que el ciclo configurado** (ej. 30 min) — el relé es el interruptor de arranque/marcha real de la máquina, no una señal de crédito |
| Canales de relé | 1 canal (un solo tipo de máquina por dispositivo) | 2 canales — un Raspberry controla una lavadora **y** una secadora a la vez |
| Entrada física | Ninguna (solo pantalla) | 2 botones físicos (GPIO de entrada): uno selecciona "lavadora", el otro "secadora" |
| Pago | QR → checkout-web → Efí Pay directo por esa sesión | QR → app propia del cliente → débito de una **wallet** prerecargada con Efí Pay |
| Dónde se elige el plan/ciclo | En checkout-web, al escanear | **Dentro de la app**, después de escanear — la pantalla/botón solo elige lavadora vs. secadora |

## 2. Modelo de datos — DECIDIDO

**Dos dispositivos independientes, cada uno enrolado por separado, igual que hoy.** No hay concepto nuevo ni campo `canal` en `Device` — un Raspberry con relé de 2 canales simplemente **enrola dos veces**: la lavadora se ancla como un dispositivo normal (como se hace hoy), y después se "describe"/enrola un segundo dispositivo (la secadora) de la misma manera — ese segundo queda asociado al segundo canal del relé. Para el backend son dos `Device` completamente comunes, cada uno con su propio `device_id`, certificado, planes de precio y estado — cero cambios de esquema.

**Lo que sí cambia, en el device-agent (firmware):** un solo proceso/Pi ahora sostiene **dos identidades** en vez de una (dos `identity.json`, uno por canal — ej. `data/lavadora/identity.json` y `data/secadora/identity.json`), dos conexiones MQTT concurrentes, y el loop de enrolamiento corre dos veces en serie al configurar la Pi por primera vez (primero aparece el código de emparejamiento de la lavadora en pantalla, se vincula desde el panel; después aparece el de la secadora, se vincula igual). La pantalla física es **una sola** y se comparte entre ambas identidades — el botón presionado decide cuál identidad/canal se está mostrando en un momento dado, no hay dos pantallas.

Consecuencia práctica: `DEVICE_DATA_DIR` pasa de ser un único directorio plano a tener una subcarpeta por canal, y `enrollment.py`/`mqtt_client.py` se instancian una vez por canal en vez de una sola vez globalmente.

## 3. Hardware y firmware (device-agent)

### 3.1 Relé de 2 canales
Módulo de relé doble (VCC, GND, IN1, IN2) — un GPIO de salida por canal (hoy se usa 1, ahora 2). `actuators.py` pasa de un solo `_pulse_out` a un diccionario `{canal: OutputDevice}`.

### 3.2 Pulso = duración del ciclo (cambio de comportamiento, no solo de valor)
Hoy (`state_machine.py`): modalidad "tiempo" manda **un solo pulso corto** y después corre una cuenta regresiva puramente visual — la máquina ya tiene el crédito y usa su propio temporizador.

Nuevo: el relé se mantiene **activado todo el ciclo real** (ej. 30 minutos seguidos). Esto cambia el rol del relé: deja de ser una señal de crédito y pasa a ser el interruptor real de marcha/arranque de la máquina. Dos consecuencias importantes a validar con el cliente:

- **Corriente real — CONFIRMADO:** máquinas de 110V, el relé lo soporta sin problema.
- **Resiliencia ante reinicios — DECIDIDO:** no se persiste ni se retoma por software. La política es operativa: **no reiniciar el servicio mientras un canal tiene un ciclo activo** (nada de deploys/`git pull`/`systemctl restart` a mitad de un lavado). Si de todos modos pasa algo (corte de luz, por ejemplo) y el ciclo se corta, el admin le recarga manualmente el crédito correspondiente al usuario afectado desde el panel — no hace falta lógica de recuperación automática. Única mejora liviana que vale la pena, sin construir un mecanismo de recuperación completo: al arrancar un ciclo, escribir un archivo simple (`activo_{canal}.flag`, con el `session_id` y los minutos que faltan) y borrarlo al terminar normal. Si el proceso arranca y ese archivo todavía existe, loguear bien visible (`ciclo_interrumpido`, session_id, canal, minutos restantes estimados) — así el admin sabe exactamente a quién compensar sin tener que adivinar ni revisar logs viejos.

### 3.3 Botones físicos (2 GPIO de entrada)
Un botón por tipo de máquina (lavadora/secadora). Al presionar uno:
1. La pantalla cambia su dibujo a ese tipo (lavadora o secadora).
2. Se genera/actualiza el QR mostrado, codificando `device_id` + `canal` (sin un plan todavía elegido — eso lo decide el usuario en la app).

Usar `gpiozero.Button` (no leer el pin a mano) — ya maneja antirrebote (`bounce_time`) sin tener que escribirlo de cero.

### 3.4 Pantalla
Dibujar ambos íconos (lavadora/secadora), resaltando cuál está seleccionado según el último botón presionado — reusa `LaundryMachineIcon`/el diseño "Pantalla QR 2.4" ya existente, agregando el estado de selección.

## 4. Backend

### 4.1 Wallet (nuevo subsistema)
No existe hoy — hay que agregar:
- Identidad de **usuario final** (distinta de `CompanyUser`, que es B2B/operador) — login propio de la app.
- `wallet_balance` por usuario, en centavos, con historial de movimientos (`wallet_transactions`: recargas vía Efí Pay, débitos por uso).
- Endpoint de recarga: igual que el checkout actual pero acreditando a una wallet en vez de confirmar una sesión puntual.
- Endpoint de débito/redención: atómico (transacción con bloqueo de fila, para evitar doble descuento si el usuario escanea dos veces rápido o hay una carrera entre dos requests).

### 4.2 Flujo de sesión — reutiliza casi todo lo que ya existe
1. Pi genera QR con `{device_id, canal}` (sin plan).
2. App escanea → `GET` planes de precio de ese `device_id`+`canal` (igual que hoy `/d/{deviceId}` en checkout-web, filtrado por canal/tipo).
3. Usuario elige un ciclo en la app → `POST` redimir: valida saldo, descuenta de la wallet, marca sesión `pagado` con `valor` = minutos reales del ciclo elegido.
4. Backend publica MQTT `pagado` al canal correspondiente — mismo mecanismo de siempre, el device-agent ya sabe escuchar esto.

### 4.3 Qué se puede borrar/simplificar
- `CompanyRubro`, `RUBRO_DEVICE_TIPOS`, toda la lógica de validar tipo-contra-rubro — ya no hace falta con un solo rubro.
- Tipos de dispositivo no-lavandería (`masajes`, `garra`) y toda su UI asociada.
- **`checkout-web` NO se retira** (decisión cerrada, sección 6.5) — su flujo (QR → Efí Pay) es exactamente el mecanismo de recarga de wallet que va a usar la app de arrendatarios. Se mantiene, y probablemente se extiende/reutiliza desde ahí en vez de reescribir un flujo de pago nuevo.

## 5. App de arrendatarios (nueva, no existe hoy)

Nombre de negocio: "app de arrendatarios" — los usuarios finales son inquilinos/arrendatarios de un edificio con lavandería compartida, no clientes anónimos de paso.

Pantallas mínimas:
- Login/registro.
- Saldo de wallet + botón "Recargar" (reusa el flujo de `checkout-web`/Efí Pay existente, pero acreditando a la wallet en vez de confirmar una sesión puntual).
- Escanear QR → ver ciclos disponibles para ese dispositivo/canal (nombre, precio, duración) → confirmar → ver resultado (éxito/saldo insuficiente).
- Historial de movimientos (recargas y usos).

## 6. Decisiones — todas cerradas

1. **Modelo de datos del canal** → dos `Device` normales, enrolados por separado (sección 2).
2. **Corriente real del relé** → confirmado, 110V, el relé lo banca.
3. **Resiliencia ante reinicio a mitad de ciclo** → política operativa (no reiniciar el servicio con un ciclo activo) + compensación manual del admin si falla igual; breadcrumb de log liviano como única ayuda de software (sección 3.2).
4. **Saldo insuficiente para algunas opciones** → la app muestra esas opciones deshabilitadas (no las oculta) hasta que el usuario recargue.
5. **checkout-web** → se queda en este proyecto tal cual, sin retirarlo. Además, su mecánica (QR → pagar con Efí Pay) es la misma que va a usar la **app de arrendatarios** para recargar la wallet — no es una pieza descartable, es la base del flujo de recarga.

## 7. Qué se reutiliza prácticamente sin cambios

- Enrolamiento por certificado X.509, mTLS, MQTT (`enrollment.py`, `ca.py`, EMQX).
- `pricing_plans` (nombre, modalidad, valor, precio) — ya soporta exactamente "ciclo largo/medio/corto" tal cual existen hoy.
- Panel-admin (gestión de empresas, dispositivos, usuarios, planes) — se simplifica, no se reescribe.
- Patrón de sesión/QR (`sessions`, `qr_token`, `checkout_url`) — cambia quién lo consume (app en vez de checkout-web) pero no la mecánica de fondo.
- Tailscale, bootstrap de Pi, documentación de hardware (pantalla ILI9341, wiring) — todo igual.
