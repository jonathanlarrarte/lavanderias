import type {
  CompanyAmbiente,
  CompanyRubro,
  DeviceEstado,
  DeviceTipo,
  InvoiceEstado,
  SubscriptionEstado,
} from "@/lib/types";

export const AMBIENTE_LABELS: Record<CompanyAmbiente, string> = {
  prueba: "Prueba",
  produccion: "Producción",
};

export const AMBIENTE_BADGE: Record<CompanyAmbiente, string> = {
  prueba: "bd-w",
  produccion: "bd-ok",
};

export const DEVICE_ESTADO_LABELS: Record<DeviceEstado, string> = {
  idle: "En espera",
  active: "Activo",
  offline: "Offline",
  maintenance: "Mantenimiento",
  suspendido: "Suspendido",
};

// Clases .bd-* del sistema de diseño (app/design-system.css) — offline y
// suspendido comparten bd-e (alerta/necesita atención); mantenimiento tiene
// su propia clase (bd-w, ámbar) en vez de caer al neutro genérico.
export const DEVICE_ESTADO_BADGE: Record<DeviceEstado, string> = {
  active: "bd-ok",
  idle: "bd-o",
  maintenance: "bd-w",
  offline: "bd-e",
  suspendido: "bd-e",
};

// Vocabulario de pill específico del rubro lavandería (LEEME.md §2: Libre/
// En uso/Sin conexión en vez de En espera/Activo/Offline) — separado de
// DEVICE_ESTADO_BADGE porque la spec de diseño usa otro texto/color acá.
// El resto de los rubros usa el genérico de arriba.
export function lavanderiaPillFor(
  estado: DeviceEstado,
  online: boolean
): { label: string; cls: string } {
  if (!online) return { label: "Sin conexión", cls: "bd-o" };
  if (estado === "active") return { label: "En uso", cls: "bd-i" };
  if (estado === "maintenance") return { label: "Mantenimiento", cls: "bd-w" };
  if (estado === "suspendido") return { label: "Suspendido", cls: "bd-e" };
  return { label: "Libre", cls: "bd-ok" };
}

export const DEVICE_TIPO_LABELS: Record<DeviceTipo, string> = {
  masajes: "Masajes",
  garra: "Garra",
  lavadora: "Lavadora",
  secadora: "Secadora",
  otro: "Otro",
};

// Mismo mapa que RUBRO_DEVICE_TIPOS en el backend (app/models/enums.py) —
// una empresa administra un solo rubro, esto fija qué DeviceTipo puede
// darse de alta en ella y qué tipo cae en la UI propia (DeviceVisualCard)
// vs la genérica.
export const RUBRO_LABELS: Record<CompanyRubro, string> = {
  lavanderia: "Lavandería (lavadoras/secadoras)",
  arcades: "Arcades (garra)",
  masajes: "Masajes",
  otro: "Otro",
};

export const RUBRO_DEVICE_TIPOS: Record<CompanyRubro, DeviceTipo[]> = {
  lavanderia: ["lavadora", "secadora"],
  arcades: ["garra"],
  masajes: ["masajes"],
  otro: ["otro"],
};

export const SUBSCRIPTION_ESTADO_LABELS: Record<SubscriptionEstado, string> = {
  activa: "Activa",
  suspendida: "Suspendida",
  cancelada: "Cancelada",
};

export const SUBSCRIPTION_ESTADO_BADGE: Record<SubscriptionEstado, string> = {
  activa: "bd-ok",
  suspendida: "bd-e",
  cancelada: "bd-o",
};

export const INVOICE_ESTADO_LABELS: Record<InvoiceEstado, string> = {
  pendiente: "Pendiente",
  pagada: "Pagada",
  vencida: "Vencida",
};

export const INVOICE_ESTADO_BADGE: Record<InvoiceEstado, string> = {
  pendiente: "bd-w",
  pagada: "bd-ok",
  vencida: "bd-e",
};

// Estados de sesión de cobro (sessions.estado) — sin "conversión a pago"
// como métrica todavía: bloqueado por la misma cuenta de MP que ingresos.
export const SESSION_ESTADO_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  pagado: "Pagado",
  activo: "Activo",
  completado: "Completado",
  expirado: "Expirado",
};

export function formatCentavos(centavos: number): string {
  return (centavos / 100).toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Mismo umbral que OFFLINE_THRESHOLD_SEG en mqtt-bridge (app/config.py,
// default 90s) — pero acá se deriva del heartbeat directo, no de
// `device.estado`. El barrido de mqtt-bridge SOLO pasa a "offline" devices
// en estado idle/active (a propósito, para no pisar maintenance/suspendido
// puestos a mano por un admin) — así que un device en mantenimiento con un
// heartbeat de hace semanas se queda con estado != "offline" para siempre,
// aunque esté desconectado de verdad. Encontrado real: "Feria del Valle"
// mostraba "Conectado" con "hace 29d" de heartbeat.
const OFFLINE_THRESHOLD_SEG = 90;

export function isDeviceOnline(ultimoHeartbeatAt: string | null): boolean {
  if (!ultimoHeartbeatAt) return false;
  const diffSec = (Date.now() - new Date(ultimoHeartbeatAt).getTime()) / 1000;
  return diffSec < OFFLINE_THRESHOLD_SEG;
}

export function formatRelative(iso: string | null): string {
  if (!iso) return "nunca";
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffSec = Math.max(0, Math.round(diffMs / 1000));

  if (diffSec < 60) return `hace ${diffSec}s`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin}m`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `hace ${diffHrs}h`;
  const diffDays = Math.round(diffHrs / 24);
  return `hace ${diffDays}d`;
}
