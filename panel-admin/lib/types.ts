import type { UserRole } from "@/lib/auth";

export type CompanyAmbiente = "prueba" | "produccion";

export interface Company {
  id: string;
  nombre: string;
  nit: string;
  ambiente: CompanyAmbiente;
  registro_abierto: boolean;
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
  registro_abierto: boolean;
  inicio_qr: boolean;
  inicio_app: boolean;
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

// SpinPay es solo lavanderías: cada dispositivo (canal de relé) es una lavadora o una secadora.
export type DeviceTipo = "lavadora" | "secadora";
export type DeviceEstado = "idle" | "active" | "offline" | "maintenance" | "suspendido";

export interface Device {
  id: string;
  codigo: string; // LV-0001 / SC-0002 — se escribe a mano en la app
  tipo: DeviceTipo;
  ubicacion: string | null;
  sede?: string | null;
  estado: DeviceEstado;
  ultimo_heartbeat_at: string | null;
  created_at: string;
  // Timing del pulso de coin-in para esta máquina — null = usa el default
  // local del device-agent (ver README, sección actuadores).
  pulso_ms: number | null;
  pulso_gap_ms: number | null;
  // Segunda máquina de la misma Raspberry Pi (canal 2 del relé): apunta al
  // dispositivo vinculado. null = es la Pi (canal 1).
  principal_id?: string | null;
  canal?: number;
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

// Solo "tiempo": el relé queda activo los minutos del ciclo.
export type PricingModalidad = "tiempo";

export interface PricingPlan {
  id: string;
  device_id: string | null;
  nombre: string;
  modalidad: PricingModalidad;
  valor: number; // minutos del ciclo
  precio_centavos: number;
  descripcion: string | null; // "Fría", "40°" — lo ve el arrendatario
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

// --- Wallet de arrendatarios (portal de empresa, /usuarios) ---

export type EndUserEstado = "pendiente" | "aprobado" | "rechazado" | "suspendido";
export type WalletMovimientoTipo = "recarga" | "uso" | "ajuste";

export interface EndUser {
  id: string;
  nombre: string;
  email: string;
  celular: string | null;
  apartamento: string | null;
  estado: EndUserEstado;
  saldo_centavos: number;
  created_at: string;
  aprobado_at: string | null;
}

export interface WalletMovimiento {
  id: string;
  tipo: WalletMovimientoTipo;
  monto_centavos: number;
  saldo_resultante_centavos: number;
  concepto: string;
  detalle: string | null;
  device_tipo: DeviceTipo | null;
  created_at: string;
}

export interface EndUserDetail extends EndUser {
  movimientos: WalletMovimiento[];
}

export interface EndUserCreated extends EndUser {
  password_temporal: string | null;
}

export interface EndUserInput {
  nombre?: string;
  email?: string;
  celular?: string | null;
  apartamento?: string | null;
  estado?: EndUserEstado;
}
