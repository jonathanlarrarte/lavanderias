# lavanderia-qr (repo: `lavanderias`)

Plataforma de cobro QR **solo para lavanderías** — fork de `plataforma-qr` (repo hermano, multi-rubro: masajes/arcades/lavandería/otro), hecho porque el cliente amplió el alcance a un negocio dedicado exclusivamente a lavanderías.

**Antes de tocar código, leé en este orden:**
1. `docs/lavanderia-qr-spec.md` — spec técnico completo: qué cambia respecto a `plataforma-qr` (rubro único, pulso = duración real del ciclo, relé de 1 o 2 canales, modelo de wallet), con todas las decisiones de diseño ya cerradas y el pinout de hardware confirmado en Pi real.
2. `docs/brief-diseno-wallet-app-admin.md` — brief de diseño (UI/UX) para la app de usuario final ("app de arrendatarios") y la recarga manual de saldo en panel-admin.
3. `LEEME.md` (raíz) — sistema de diseño ya existente y parcialmente construido para la app de usuario (tokens, tipografía, máquinas animadas, 4 pantallas ya diseñadas) — no es un diseño nuevo, es la base a extender.
4. `docs/modulos-ui.md` y `docs/arquitectura-plataforma-pagos-qr.md` — inventario de módulos y arquitectura general, heredados de `plataforma-qr` (todavía describen el sistema multi-rubro viejo en varias partes — la simplificación a un solo rubro es trabajo pendiente, no algo ya hecho).

**Estado actual (2026-12):** este repo es una **copia tal cual** de `plataforma-qr` en el momento del fork — todavía NO se simplificó nada (sigue teniendo el sistema de rubros, los tipos masajes/garra, etc.). Lo único nuevo son los documentos de `docs/` con el plan. La implementación real (sacar rubros, agregar wallet, relé de 2 canales, la app de arrendatarios) todavía no arrancó.

**El firmware del dispositivo vive en un repo separado:** `agent-lavanderias` (antes `device-agent/` dentro de este mismo repo) — se separó a propósito para que una Raspberry Pi pueda clonar solo eso, sin todo el resto de la plataforma.

**Material de diseño sin procesar:** si hay un archivo `.dc.html` en `designs/`, es un export crudo de Claude Design (código propio del editor, comprimido) — no se lee como texto ni se copia al código; hace falta verlo renderizado (navegador o capturas) para transcribirlo a los docs de arriba.
