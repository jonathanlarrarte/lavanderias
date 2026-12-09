/** $18.500 — pesos colombianos sin decimales. */
export function pesos(centavos: number, signo = false): string {
  const valor = "$" + Math.round(Math.abs(centavos) / 100).toLocaleString("es-CO");
  if (signo) return (centavos >= 0 ? "+" : "−") + valor;
  return centavos < 0 ? "−" + valor : valor;
}

const TZ = "America/Bogota";

export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}

/** "Hoy, 8:40" · "Ayer, 19:05" · "2 dic, 10:31" */
export function cuando(iso: string): string {
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString("es-CO", { timeZone: TZ });
  const hoy = new Date();
  const ayer = new Date(Date.now() - 86_400_000);
  const h = hora(iso);
  if (dia(d) === dia(hoy)) return `Hoy, ${h}`;
  if (dia(d) === dia(ayer)) return `Ayer, ${h}`;
  return `${d.toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: TZ }).replace(".", "")}, ${h}`;
}

export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function primerNombre(nombre: string): string {
  const p = nombre.trim().split(/\s+/)[0] ?? nombre;
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/** Saca la referencia de máquina de lo que traiga un QR: la URL de la app
 * (/m/LV-0001), la del pago suelto (/d/<uuid>) o el código a mano. */
export function refDeQr(texto: string): string | null {
  const t = texto.trim();
  const codigo = t.match(/\b(LV|SC)-?(\d{1,6})\b/i);
  const uuid = t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (/\/m\/[^/?#]+/.test(t)) return decodeURIComponent(t.split("/m/")[1].split(/[/?#]/)[0]);
  if (uuid) return uuid[0].toLowerCase();
  if (codigo) return `${codigo[1].toUpperCase()}-${codigo[2].padStart(4, "0")}`;
  return null;
}
