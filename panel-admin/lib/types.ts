import type { UserRole } from "@/lib/auth";

export type CompanyAmbiente = "prueba" | "produccion";

// Una empresa administra UN solo rubro — fija para siempre qué DeviceTipo
// puede dar de alta (ver RUBRO_DEVICE_TIPOS en lib/format.ts) y qué UI le
// muestra /mi-empresa.
export type CompanyRubro = "lavanderia" | "arcades" | "masajes" | "otro";

export interface Company {
  id: string;
  nombre: string;
  nit: string;
  ambiente: CompanyAmbiente;
  rubro: CompanyRubro;
  created_at: string;
  efipay_configured: boolean;
}

export interface EfipayCredentials {
  efipay_client_id?: string;
  efipay_client_secret?: string;
  efipay_webhook_token?: string;
  efipay_office_id?: string;
}

export interface CompanyCreated extends Company {
  admin_email: string;
  admin_temp_password: string;
}

export interface MeCompany {
  id: string;
  nombre: string;
  nit: string;
  ambiente: CompanyAmbiente;
  rubro: CompanyRubro;
  plan_nombre: string | null;
  max_devices: number;
  device_count: number;
}

export interface ApiKey {
  id: string;
  label: string;
  created_at: string;
  revoked_at: string | null;
}

export interface ApiKeyCreated extends ApiKey {
  api_key: string;
}

export type DeviceTipo = "masajes" | "garra" | "lavadora" | "secadora" | "otro";
export type DeviceEstado = "idle" | "active" | "offline" | "maintenance" | "suspendido";

export interface Device {
  id: string;
  tipo: DeviceTipo;
  ubicacion: string | null;
  estado: DeviceEstado;
  ultimo_heartbeat_at: string | null;
  created_at: string;
  // Timing del pulso de coin-in para esta máquina — null = usa el default
  // local del device-agent (ver README, sección actuadores).
  pulso_ms: number | null;
  pulso_gap_ms: number | null;
}

export interface DeviceWithCompany extends Device {
  empresa_id: string;
  empresa_nombre: string;
}

export interface SubscriptionPlan {
  id: string;
  nombre: string;
  precio_mensual_centavos: number;
  incluye_soporte: boolean;
  max_devices: number;
}

export type SubscriptionEstado = "activa" | "suspendida" | "cancelada";

export interface CompanySubscription {
  id: string;
  plan_id: string;
  estado: SubscriptionEstado;
  fecha_inicio: string;
  proximo_cobro_at: string;
}

export type InvoiceEstado = "pendiente" | "pagada" | "vencida";

export interface PlatformInvoice {
  id: string;
  periodo: string;
  monto_centavos: number;
  estado: InvoiceEstado;
  metodo_cobro: string | null;
  referencia_pago: string | null;
  creado_at: string;
}

export type PricingModalidad = "tiempo" | "intentos";

export interface PricingPlan {
  id: string;
  device_id: string | null;
  nombre: string;
  modalidad: PricingModalidad;
  valor: number; // minutos si modalidad=tiempo, intentos/pulsos si modalidad=intentos
  precio_centavos: number;
  created_at: string;
}

export interface DeviceSessionStats {
  device_id: string;
  tipo: DeviceTipo;
  ubicacion: string | null;
  online: boolean;
  total_sesiones: number;
  sesiones_por_estado: Record<string, number>;
  ingresos_centavos: number;
  transacciones_exitosas: number;
  transacciones_no_aprobadas: number;
}

export interface CompanyStats {
  devices_online: number;
  devices_total: number;
  sesiones_total: number;
  sesiones_por_estado: Record<string, number>;
  ingresos_centavos: number;
  transacciones_exitosas: number;
  transacciones_no_aprobadas: number;
  por_dispositivo: DeviceSessionStats[];
}

export interface CompanyUser {
  id: string;
  email: string;
  rol: UserRole;
  created_at: string;
}

export interface CompanyUserCreated {
  email: string;
  rol: UserRole;
  temp_password: string;
}
