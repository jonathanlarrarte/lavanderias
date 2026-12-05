# App de lavandería — guía de diseño para implementación

Este documento describe la UI diseñada en el lienzo "Lavandería App UI". Úsalo como especificación: los archivos `.dc.html` del lienzo usan un formato propio del editor y **no** se deben copiar al proyecto; sirven solo como referencia visual.

> Nombre de la app, nombres de usuario, tiempos y números de máquina son datos de ejemplo.

---

## 1. Stack

Por definir. Las animaciones están hechas con SVG + CSS, que se reutilizan tal cual en web (React, Vue, Next, etc.). En React Native o Flutter hay que reescribirlas con la librería de animación del framework (Reanimated, `AnimationController`, o Lottie) respetando las mismas duraciones y movimientos de la sección 4.

---

## 2. Tokens de diseño

### Colores

| Token | Valor | Uso |
|---|---|---|
| `ink` | `#0E2A3B` | Texto principal, contornos de máquinas, tarjeta oscura |
| `muted` | `#52666F` | Texto secundario |
| `bg` | `#F2F8FA` | Fondo de pantalla |
| `surface` | `#FFFFFF` | Tarjetas, barra inferior |
| `line` | `#D5E3E9` | Bordes de tarjetas |
| `tint-water` | `#EAF5F8` | Fondo del área de lavadoras |
| `tint-heat` | `#FFF1EA` | Fondo del área de secadoras |
| `tint-off` | `#E8EEF1` | Fondo de máquinas sin conexión |
| `primary` | `#0B6A88` | Botones principales, ítem activo |
| `aqua` | `#1FB6C9` | Lavado, burbujas, progreso |
| `aqua-light` | `#3BD0E3` | Acentos sobre fondo oscuro |
| `coral` | `#FF7A59` | Secadoras, calor, vapor |
| `ok` | `#22B07D` | Conectada, libre |
| `error` | `#D92D20` / `#B42318` | Falla / acción destructiva |
| `offline` | `#6C7B85` | Contorno y badge sin conexión |

### Tipografía

- Títulos: **Bricolage Grotesque** 800 (Google Fonts).
- Cuerpo: **Plus Jakarta Sans** 400/500/600/700 (Google Fonts).
- Títulos de pantalla 20–30 px, cuerpo 15 px, etiquetas 12–13 px.

### Forma y espacio

- Pantalla móvil base: 390 × 844.
- Márgenes laterales: 20 px. Radio de tarjetas: 22 px; hero: 30–32 px; botones: pill (radio ≥ 26 px).
- Áreas táctiles mínimas: 44 px (botones principales 52–54 px).

### Estados de pill (etiqueta de estado)

| Estado | Fondo | Texto | Punto |
|---|---|---|---|
| Libre | `#DCF5EA` | `#0B6240` | `#22B07D` |
| En uso | `#DDF1F6` | `#0A5570` | `#1FB6C9` |
| Terminando | `#FFE7DD` | `#8A3416` | `#FF7A59` |
| Sin conexión | `#E6ECEF` | `#46565F` | `#7D8B95` |

---

## 3. Pantallas

### 3.1 Inicio
- Encabezado: saludo ("Buenos días" + nombre) y avatar con iniciales.
- Tarjeta oscura "Tu ciclo en curso": mini lavadora girando, nombre de la máquina, barra de progreso y minutos restantes. Navega al detalle del ciclo.
- Sección "Máquinas": contador "cerca de ti" y filtros Todas / Lavadoras / Secadoras.
- Cuadrícula de 2 columnas con tarjetas de máquina: ilustración animada, nombre y pill de estado. Una máquina sin conexión navega a la pantalla "Sin conexión".
- Barra inferior: Inicio, botón central circular "Escanear" (abre Registro) e Historial.

### 3.2 Ciclo en curso
- Barra superior: volver, nombre de la máquina con indicador "Conectada", menú de opciones.
- Lavadora grande animada (en uso).
- Tiempo restante en grande, hora de término, tipo de ciclo y temperatura.
- 4 etapas: Prelavado, Lavado, Enjuague, Centrifugado (la activa tiene un progreso parcial parpadeante).
- Interruptor "Avisarme cuando termine" y botón destructivo "Cancelar ciclo".

### 3.3 Registrar máquina
- Pasos: 1 Escanear, 2 Nombre, 3 Conectar (solo el 1 está diseñado).
- Visor oscuro con esquinas de encuadre, máquina con ondas y línea de escaneo, texto parpadeante "Apunta al código QR de la máquina".
- Alternativa manual: campo de código (`LV-0000`) y botón "Registrar máquina".
- Pendiente de diseñar: pasos 2 y 3, y la pantalla de éxito (usar la animación "Registrada").

### 3.4 Sin conexión
- Banner amarillo superior: "Sin internet · mostrando datos de hace N min" (`#FFF1CC` con texto `#5E4200`).
- Máquina gris con borde punteado y arcos de señal que parpadean en secuencia.
- Título, explicación, 3 pasos de ayuda, botón "Reintentar conexión" y enlace "Reportar un problema".
- Mientras no haya conexión no se puede iniciar un ciclo.

---

## 4. Máquinas animadas

Hay dos dibujos base (lavadora y secadora) y un conjunto de estados. Todo es un SVG con `viewBox="0 -8 100 128"` (proporción 100:128).

### Estructura del SVG (capas, de atrás hacia adelante)

1. Ondas (`.rpl`): círculos `cx=50 cy=60 r=56`, solo en registro.
2. Grupo principal (recibe `float` o `shake` según el estado):
   - Cuerpo: `rect x=6 y=4 w=88 h=112 rx=14`.
   - Panel superior: `path` redondeado arriba (`M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z`).
   - Perilla: círculo `cx=23 cy=17 r=6`.
   - Lavadora: ranura `rect x=36 y=13 w=26 h=8 rx=4`. Secadora: línea ondulada de calor (`M36 17q3.5-5 7 0t7 0t7 0`).
   - LED: círculo `cx=78 cy=17 r=3.5`.
   - Aro de la puerta: círculo `cx=50 cy=75 r=32`; vidrio: `r=25`.
   - Tambor: grupo con un círculo invisible `r=22` (para fijar el centro de giro) y 3 círculos de ropa (`r` 7, 8 y 5).
   - Brillo del vidrio: `path M34 66a18 18 0 0 1 10-11`.
3. Burbujas (lavadora en uso) o vapor (secadora): círculos pequeños que suben.
4. Línea de escaneo (solo registrando): `rect x=8 y=8 w=84 h=3`.
5. Badge de estado en la esquina superior derecha (`translate(87 2)`, radio 11): wifi verde (conectada), wifi tachado gris (sin conexión), check verde (registrada) o "!" rojo (falla).

Importante: los elementos animados con `transform` necesitan `transform-box: fill-box; transform-origin: center`.

### Variables de color por tipo/estado

```css
.mc{--body:#fff;--panel:#D4ECF2;--ring:#BFE3EB;--glass:#EAF7FA;
    --c1:#1FB6C9;--c2:#0F6E8C;--c3:#8FDDE8;--led:#22B07D;--line:#0E2A3B;--dial:#0E2A3B}
.mc.dry{--panel:#FFE0D4;--ring:#FFD3C2;--glass:#FFF3EC;--c1:#FF7A59;--c2:#F2B134;--c3:#FFB59E}
.mc.off{--body:#EEF2F4;--panel:#DEE5E9;--ring:#CCD6DC;--glass:#E4EAEE;
        --c1:#B7C3CA;--c2:#9EACB5;--c3:#CAD4DA;--led:#9EACB5;--line:#6C7B85;--dial:#6C7B85}
.mc.off .body{stroke-dasharray:5 4}   /* borde punteado = sin conexión */
```

Contornos: 2.5 px en cuerpo, panel y aro; 2 px en vidrio y ranura.

### Animaciones (keyframes)

| Nombre | Efecto | Duración | Dónde |
|---|---|---|---|
| `spin` | Rotación 360° del tambor | 2.4 s lineal infinito (1.1 s en "rápido") | En uso, secando, terminando |
| `shake` | Vibración horizontal ±0.7 px | 0.18 s lineal infinito | Máquinas funcionando o con falla |
| `float` | Sube y baja 4 px | 3 s ease-in-out | Libre, registrada |
| `pulse` | Escala 0.8–1.2 y opacidad 0.4–1 | 1.6 s | LED de máquina en uso |
| `blink` | Opacidad 1 ↔ 0.25 | 1.4 s | Badge sin conexión, LED terminando/falla |
| `rise` | Burbuja sube 20 px y se desvanece | 2.4 s, con desfases 0 / 0.8 / 1.5 s | Lavadora en uso |
| `steam` | Vapor sube 30 px, crece a 1.4× y se desvanece | 2.6 s, con desfases | Secando, terminando |
| `ripple` | Onda escala de 0.7× a 1.55× y se desvanece | 2.4 s, segunda onda con 1.2 s de desfase | Registrando (aqua), registrada (verde) |
| `sweep` | Línea de escaneo baja 100 px y vuelve | 2.2 s ease-in-out | Registrando |
| `sig` | Arcos de señal encienden en secuencia | 1.8 s, desfases 0 / 0.25 / 0.5 s | Pantalla Sin conexión |

### Matriz de estados

| Estado | Lavadora | Secadora |
|---|---|---|
| Libre | `float`, LED fijo verde, badge wifi verde | Igual, variante `dry` |
| En uso / Secando | `shake` + `spin` + burbujas + LED `pulse` | `shake` + `spin` + 2 vapores |
| Terminando | — | `spin` rápido, 3 vapores, LED coral `blink` |
| Sin conexión | Variante `off`, sin animación, badge `blink` | Igual, variante `dry off` |
| Registrando | Ondas aqua + línea de escaneo, LED aqua `pulse` | Igual |
| Registrada | Ondas verdes + `float` + badge check | Igual |
| Con falla | — | `shake`, LED rojo `blink`, badge "!" rojo `blink`, fondo `#FDECEA` |

La falla y el estado "terminando" están diseñados para secadora, pero aplican igual a lavadora.

---

## 5. Accesibilidad

- Las ilustraciones son decorativas (`aria-hidden="true"`); el estado siempre aparece también como texto en la pill.
- Respetar `prefers-reduced-motion`: desactivar todas las animaciones y dejar el estado estático.
- Botones de solo ícono con `aria-label` (volver, más opciones, escanear).
- Contraste de texto ≥ 4.5:1; no comunicar el estado solo con color (el texto y el badge lo refuerzan).

---

## 6. Pendiente por diseñar

- Registro: pasos 2 (nombre) y 3 (conectar) y pantalla de éxito.
- Historial.
- Pago o inicio de ciclo desde una máquina libre.
- Estado de "puerta abierta" y notificaciones de fin de ciclo.
