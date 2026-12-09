import type { DeviceTipo } from "@/lib/types";

export const DEVICE_TIPO_LABELS: Record<DeviceTipo, string> = {
  lavadora: "Lavadora",
  secadora: "Secadora",
};

export function formatCentavos(centavos: number): string {
  return (centavos / 100).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });
}

// `modalidad` siempre es "tiempo" (SpinPay solo cobra ciclos por minutos).
export function formatValor(_modalidad: "tiempo", valor: number): string {
  return `${valor} minuto${valor === 1 ? "" : "s"}`;
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
