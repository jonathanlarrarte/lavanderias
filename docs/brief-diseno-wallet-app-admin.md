# Brief de diseño — wallet, app de arrendatarios y recarga manual en admin

Para pasar a Claude Design. Pide completar un sistema de diseño que **ya existe y está parcialmente armado** (`LEEME.md`, raíz del repo `lavanderias`) — no es un rediseño desde cero, es terminar lo que falta más la parte de wallet que no estaba contemplada todavía.

## 0bis. Archivo de referencia visual (`.dc.html`)

El resultado de este brief en Claude Design se descarga como `.dc.html` — el mismo formato que ya advierte `LEEME.md`: código propio del editor (comprimido/ofuscado), **no se lee como texto ni se ejecuta/transcribe automáticamente** — hace falta abrirlo en un navegador y mirarlo (o sacar capturas de pantalla) para poder transcribir sus tokens y composición a este documento, igual que se hizo la primera vez con la v1. Guardar el archivo descargado en `designs/` (carpeta nueva, fuera de `docs/` y del código de la app) — es material de referencia, no algo que se copie al proyecto tal cual.

---

## 0. Contexto — qué ya existe (no rediseñar esto, extenderlo)

Hay un lienzo de Claude Design previo ("Lavandería App UI") con sistema de diseño completo documentado en `LEEME.md`:
- **Tokens de color**: paleta clara agua/coral (`primary #0B6A88`, `aqua #1FB6C9` para lavado, `coral #FF7A59` para secado, estados libre/en-uso/terminando/sin-conexión con sus propios colores de pill).
- **Tipografía**: Bricolage Grotesque (títulos) + Plus Jakarta Sans (cuerpo).
- **Sistema de máquinas animadas**: SVG con estados (libre, en uso, terminando, sin conexión, registrando, registrada, con falla), toda la matriz de animaciones (spin, shake, float, pulse, burbujas, vapor) ya definida.
- **4 pantallas ya diseñadas**: Inicio (grilla de máquinas + ciclo en curso), Ciclo en curso (detalle con etapas), Registrar máquina (paso 1 de 3, escaneo), Sin conexión.
- **Pendientes que el propio doc ya señala**: registro pasos 2-3 y éxito, historial, "pago o inicio de ciclo desde una máquina libre", estado de puerta abierta, notificaciones de fin de ciclo.

Este brief pide completar esos pendientes (varios ya coinciden con lo que necesitamos) **más** agregar el concepto de wallet, que no estaba contemplado en la v1.

---

## 1. App de arrendatarios — pantallas nuevas a diseñar

### 1.1 Selección de ciclo y pago (el pendiente "pago o inicio de ciclo" del doc viejo)
Aparece después de escanear el QR de una máquina libre (desde el flujo de Registrar máquina, o desde tocar una máquina ya registrada en Inicio).

- Encabezado: nombre/ilustración de la máquina escaneada (reusa el sistema de máquinas animadas existente, estado "libre").
- Lista de ciclos disponibles para esa máquina (vienen del admin: nombre, ej. "Ciclo largo", precio, duración) — tarjetas seleccionables.
- **Si el saldo de la wallet no alcanza para una opción**, esa tarjeta se muestra deshabilitada/atenuada (no oculta), con un texto corto tipo "Saldo insuficiente".
- Saldo actual de la wallet visible arriba, para que el usuario entienda por qué algunas opciones están deshabilitadas.
- Botón de confirmar (solo habilitado si hay una opción seleccionada y alcanza el saldo) → muestra un estado de "Procesando" breve → éxito (navega a "Ciclo en curso", la pantalla que ya existe) o error (saldo insuficiente si cambió algo, máquina ya tomada por otro, etc.)

### 1.2 Wallet — pantalla nueva, no existía en la v1
- Saldo actual, grande, arriba (mismo trato visual que el tiempo restante en "Ciclo en curso" — es el número más importante de la pantalla).
- Botón "Recargar" → lleva a una pantalla simple: ingresar monto (o elegir entre 3-4 montos sugeridos tipo chips: $20.000 / $50.000 / $100.000 / otro monto), botón "Continuar" que redirige a la pasarela de pago (fuera de la app, como un checkout web normal).
- Lista de movimientos recientes (recargas en verde/positivo, usos de máquina en el color del tipo — aqua para lavado, coral para secado — con el nombre de la máquina y el monto descontado). Mismo lenguaje visual que el historial de la sección 1.3, puede ser la misma pantalla con un filtro, a criterio del diseño.

### 1.3 Historial (pendiente ya señalado en el doc viejo)
Lista cronológica de usos de máquina (qué máquina, qué ciclo, cuánto costó, cuándo) — puede combinarse con 1.2 si tiene más sentido como una sola pantalla con tabs "Todo / Recargas / Usos".

### 1.4 Registro — completar pasos 2 y 3 (pendiente ya señalado)
- Paso 2: nombre que el usuario le pone a la máquina (ej. "Lavadora del 2do piso") — formulario simple, mismo lenguaje visual que el resto.
- Paso 3: conectar/confirmar — probablemente un resumen antes de guardar.
- Pantalla de éxito: usar la animación "Registrada" que ya está definida (ondas verdes + float + badge check), ya documentada en el sistema existente, solo falta la composición de esta pantalla puntual.

### 1.5 Nice-to-have si hay tiempo (no bloqueante)
- Notificación/pantalla de "tu ciclo terminó" (mencionado como pendiente en el doc viejo).
- Estado de "puerta abierta" en la ilustración de máquina (mencionado como pendiente).

---

## 2. Panel-admin — recarga manual a un usuario (superficie distinta, paleta violeta/cian "nebula" existente — NO usar la paleta agua/coral de la app de arrendatarios acá, son dos marcas separadas a propósito)

Caso de uso: compensar a un usuario si un ciclo se cortó por un corte de luz u otro imprevisto (ver spec técnico, sección de resiliencia) — el admin de la empresa necesita poder encontrar a un usuario y ajustarle el saldo a mano, con registro de motivo.

### 2.1 Buscador de usuarios (nueva vista o sub-sección dentro de "Mi empresa")
- Campo de búsqueda por email o nombre.
- Resultado: lista simple con nombre, email, saldo actual.

### 2.2 Ficha de usuario
- Saldo actual, grande.
- Historial de movimientos (mismos datos que ve el usuario en su app, del lado admin).
- Botón "Ajustar saldo" → modal: monto (puede ser positivo o negativo), motivo obligatorio (campo de texto corto, ej. "Compensación — ciclo interrumpido por corte de luz, sesión #1234") — reusa el lenguaje de modal/confirmación que ya existe en panel-admin (`ConfirmDeleteDialog` como referencia de patrón, aunque este no es un delete).

---

## 3. Qué NO tocar

- El sistema de máquinas animadas (sección 4 de `LEEME.md`) ya está terminado y validado — reusar tal cual, no rediseñar.
- Las 4 pantallas ya diseñadas de la app (Inicio, Ciclo en curso, Registrar paso 1, Sin conexión) — extender el mismo lenguaje, no empezar de cero.
- La paleta violeta/cian de panel-admin no se mezcla con la paleta agua/coral de la app — son marcas visualmente separadas a propósito (dispositivo físico + app de cliente final usan una identidad; panel de operación usa otra).
