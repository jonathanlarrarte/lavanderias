import type { Checkout, CheckoutPayResult, DeviceCheckoutResult, Storefront } from "@/lib/types";

// Sin dominio/TLS todavía (mismo criterio que panel-admin, ver su
// lib/api.ts): si no se fija NEXT_PUBLIC_API_URL en build time, se arma con
// el mismo host desde el que se abrió esta página — funciona tanto por IP
// pública como por localhost/túnel SSH, sin hardcodear nada.
function apiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") return `http://${window.location.hostname}:8000`;
  return "http://localhost:8000";
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });

  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const body = await response.json();
      message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      // sin body JSON — se deja el mensaje genérico.
    }
    throw new ApiError(response.status, message);
  }

  return response.json() as Promise<T>;
}

export const api = {
  // Sin auth — el qr_token en sí es la autorización (192 bits de entropía,
  // ver services/api-core/app/api/v1/checkout.py).
  getCheckout: (token: string) => request<Checkout>(`/api/v1/checkout/${token}`),

  // Si redirect_url viene seteado hay que mandar al cliente ahí (checkout
  // hosteado de Efí Pay) — si no, ya se resolvió acá mismo (fallback mock,
  // sin Efí Pay configurado).
  payCheckout: (token: string) =>
    request<CheckoutPayResult>(`/api/v1/checkout/${token}/pay`, { method: "POST" }),

  // Sin auth — device_id es público (ver services/api-core/app/api/v1/devices.py).
  getStorefront: (deviceId: string) => request<Storefront>(`/api/v1/devices/${deviceId}/storefront`),

  startDeviceCheckout: (deviceId: string, pricingPlanId: string) =>
    request<DeviceCheckoutResult>(`/api/v1/devices/${deviceId}/checkout`, {
      method: "POST",
      body: JSON.stringify({ pricing_plan_id: pricingPlanId }),
    }),
};
