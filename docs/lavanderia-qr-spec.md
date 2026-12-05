# lavanderia-qr — spec inicial

Documento base para el proyecto nuevo (repo separado, nombre acordado `lavanderia-qr`), construido como copia de `plataforma-qr` y simplificado a un solo rubro. Describe los cambios que pidió el cliente sobre el modelo actual, con recomendaciones marcadas donde hizo falta llenar un vacío de diseño — todas abiertas a corrección.

## 1. Qué cambia respecto a `plataforma-qr`

| Tema | Hoy (`plataforma-qr`) | Nuevo (`lavanderia-qr`) |
|---|---|---|
| Rubros | Multi-rubro (masajes/arcades/lavandería/otro) | Un solo rubro: lavandería |
| Pulso del relé | Pulso breve (100ms–1s) simulando un acceptor de monedas — la máquina corre con su propio temporizador | El pulso **dura exactamente lo mismo que el ciclo configurado** (ej. 30 min) — el relé es el interruptor de arranque/marcha real de la máquina, no una señal de crédito |
| Canales de relé | 1 canal (un solo tipo de máquina por dispositivo) | **1 canal (default) o 2 canales (opcional)** — una Pi puede controlar una sola máquina, o dos (cualquier combinación: lavadora+secadora, lavadora+lavadora, secadora+secadora) |
| Entrada física | Ninguna (solo pantalla) | **Solo si hay 2 canales:** 2 botones físicos (GPIO de entrada), uno por canal. Si hay un solo canal, no hace falta ningún botón — se comporta igual que hoy |
| Pago | QR → checkout-web → Efí Pay directo por esa sesión | QR → app propia del cliente → débito de una **wallet** prerecargada con Efí Pay |
| Dónde se elige el plan/ciclo | En checkout-web, al escanear | **Dentro de la app**, después de escanear — el botón físico (si hay 2 canales) solo elige qué canal mostrar, no el ciclo |

## 2. Modelo de datos — DECIDIDO (flexible: 1 obligatorio, 2do 100% opcional)

**Cada canal es un `Device` normal, enrolado por separado, igual que hoy.** No hay concepto nuevo ni campo `canal` en `Device` — cero cambios de esquema. Lo que cambia es que una Pi puede sostener **una o dos** identidades en vez de siempre una:

- **Canal 1 — siempre.** Se enrola exactamente como cualquier dispositivo hoy: código de emparejamiento en pantalla, se vincula desde el panel, el admin elige su tipo (lavadora o secadora) ahí mismo, como ya se hace. **Si el cliente solo tiene una máquina, acá termina todo** — el dispositivo se comporta exactamente igual que el sistema actual: QR directo, sin botones, sin pantalla de selección, cero código nuevo en ese camino.
- **Canal 2 — opcional, se agrega cuando se necesita, no automático.** Si más adelante el cliente suma una segunda máquina (de cualquier tipo, no necesariamente la complementaria — puede ser otra lavadora), en el panel aparece un botón "Agregar segunda máquina" en la ficha del dispositivo ya enrolado. Al apretarlo, se manda un comando MQTT al topic `commands` que la Pi ya escucha hoy (mismo mecanismo que "activar"/"desactivar"), pidiéndole que arranque un segundo enrolamiento. Aparece un código nuevo en pantalla, se vincula igual que el primero, con su propio tipo elegido libremente.

**En el device-agent (firmware):** mientras exista una sola identidad en disco, el firmware se comporta exactamente como hoy (sin cambios de comportamiento). Si hay una segunda, recién ahí: dos `identity.json` (uno por canal, en subcarpetas separadas de `DEVICE_DATA_DIR`), dos conexiones MQTT concurrentes, y los botones físicos pasan a ser relevantes. La pantalla física es **una sola** y se comparte — el botón presionado decide cuál identidad se muestra en cada momento. Los botones están atados al **canal** (1 o 2), no a un tipo fijo — cada uno dibuja/usa el tipo real de lo que esté enrolado ahí, sea cual sea.

### Pinout confirmado (validado en hardware real esta sesión)

| Función | Pin físico | GPIO |
|---|---|---|
| VCC relé (ambos canales, comparten alimentación) | 2 | — (5V) |
| GND relé (ambos canales) | 34 | — |
| Canal 1 — IN1 | 37 | GPIO26 |
| Canal 2 — IN2 (si existe) | 31 | GPIO6 |
| Botón canal 1 (si existe canal 2) | 32 | GPIO12 |
| Botón canal 2 (si existe canal 2) | 33 | GPIO13 |

Un relé de 2 canales comparte un solo VCC/GND para ambos — solo hace falta un GPIO más (IN2) respecto al cableado de 1 canal ya probado hoy. `gpiozero.Button` (no leer el pin a mano) trae pull-up interno por default — un botón sin cablear (instalación de 1 sola máquina) simplemente nunca se "presiona", no da falsos positivos ni requiere nada especial en el código para omitirlo.

## 3. Hardware y firmware (device-agent)

### 3.1 Relé de 1 o 2 canales
Ver pinout en sección 2. `actuators.py` pasa de un solo `_pulse_out` a un diccionario `{canal: OutputDevice}`, poblado según cuántas identidades haya enroladas (1 o 2 entradas, nunca hardcodeado a 2).

### 3.2 Pulso = duración del ciclo (cambio de comportamiento, no solo de valor)
Hoy (`state_machine.py`): modalidad "tiempo" manda **un solo pulso corto** y después corre una cuenta regresiva puramente visual — la máquina ya tiene el crédito y usa su propio temporizador.

Nuevo: el relé se mantiene **activado todo el ciclo real** (ej. 30 minutos seguidos). Esto cambia el rol del relé: deja de ser una señal de crédito y pasa a ser el interruptor real de marcha/arranque de la máquina. Dos consecuencias importantes a validar con el cliente:

- **Corriente real — CONFIRMADO:** máquinas de 110V, el relé lo soporta sin problema.
- **Resiliencia ante reinicios — DECIDIDO:** no se persiste ni se retoma por software. La política es operativa: **no reiniciar el servicio mientras un canal tiene un ciclo activo** (nada de deploys/`git pull`/`systemctl restart` a mitad de un lavado). Si de todos modos pasa algo (corte de luz, por ejemplo) y el ciclo se corta, el admin le recarga manualmente el crédito correspondiente al usuario afectado desde el panel — no hace falta lógica de recuperación automática. Única mejora liviana que vale la pena, sin construir un mecanismo de recuperación completo: al arrancar un ciclo, escribir un archivo simple (`activo_{canal}.flag`, con el `session_id` y los minutos que faltan) y borrarlo al terminar normal. Si el proceso arranca y ese archivo todavía existe, loguear bien visible (`ciclo_interrumpido`, session_id, canal, minutos restantes estimados) — así el admin sabe exactamente a quién compensar sin tener que adivinar ni revisar logs viejos.

### 3.3 Botones físicos — solo si hay 2 canales
Un botón por canal (ver pinout). Al presionar uno:
1. La pantalla cambia su dibujo al tipo real de ESE canal (lo que haya quedado enrolado ahí — lavadora o secadora, no asumido).
2. Se genera/actualiza el QR mostrado, codificando `device_id` de ese canal (sin un plan todavía elegido — eso lo decide el usuario en la app).

Con un solo canal enrolado, esta sección no aplica — ver flujo simple en sección 2.

### 3.4 Pantalla
Con 2 canales: dibuja el ícono correspondiente al canal activo (lavadora o secadora, según lo que esté enrolado ahí), reusando `LaundryMachineIcon`/el diseño "Pantalla QR 2.4" existente. Con 1 solo canal: sin cambios respecto al diseño actual.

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
