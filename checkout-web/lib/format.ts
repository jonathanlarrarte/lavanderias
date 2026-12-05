import type { DeviceTipo } from "@/lib/types";

export const DEVICE_TIPO_LABELS: Record<DeviceTipo, string> = {
  masajes: "Masajes",
  garra: "Garra",
  lavadora: "Lavadora",
  secadora: "Secadora",
  otro: "Dispositivo",
};

export function formatCentavos(centavos: number): string {
  return (centavos / 100).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });
}

export function formatValor(modalidad: "tiempo" | "intentos", valor: number): string {
  if (modalidad === "tiempo") return `${valor} minuto${valor === 1 ? "" : "s"}`;
  return `${valor} intento${valor === 1 ? "" : "s"}`;
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
