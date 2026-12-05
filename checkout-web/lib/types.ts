export type SessionEstado = "pendiente" | "pagado" | "expirado" | "activo" | "completado";
export type PricingModalidad = "tiempo" | "intentos";
export type DeviceTipo = "masajes" | "garra" | "lavadora" | "secadora" | "otro";
export type DeviceEstado = "idle" | "active" | "offline" | "maintenance" | "suspendido";

export interface StorefrontPlan {
  id: string;
  nombre: string;
  modalidad: PricingModalidad;
  valor: number;
  precio_centavos: number;
}

export interface Storefront {
  empresa_nombre: string;
  device_tipo: DeviceTipo;
  device_ubicacion: string | null;
  device_estado: DeviceEstado;
  planes: StorefrontPlan[];
}

export interface DeviceCheckoutResult {
  qr_token: string;
  checkout_url: string;
}

export interface Checkout {
  estado: SessionEstado;
  empresa_nombre: string;
  device_tipo: DeviceTipo;
  device_ubicacion: string | null;
  plan_nombre: string;
  modalidad: PricingModalidad;
  valor: number;
  precio_centavos: number;
  expira_at: string;
}

export interface CheckoutPayResult extends Checkout {
  redirect_url: string | null;
}
