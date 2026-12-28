import { getToken, type UserRole } from "@/lib/auth";
import type {
  ApiKey,
  ApiKeyCreated,
  Company,
  CompanyAmbiente,
  CompanyCreated,
  CompanyStats,
  CompanySubscription,
  CompanyUser,
  CompanyUserCreated,
  Device,
  DeviceTipo,
  DeviceWithCompany,
  EfipayCredentials,
  EndUser,
  EndUserCreated,
  EndUserDetail,
  EndUserEstado,
  EndUserInput,
  WalletMovimiento,
  MeCompany,
  PlatformInvoice,
  PricingModalidad,
  PricingPlan,
  SubscriptionPlan,
} from "@/lib/types";

// Sin dominio/TLS todavía (ver README): si no se fija NEXT_PUBLIC_API_URL en
// build time, se arma con el mismo host desde el que se abrió el panel —
// funciona tanto por IP pública como por localhost/túnel SSH, sin hardcodear
// nada. Cuando exista Traefik + dominio, alcanza con setear NEXT_PUBLIC_API_URL.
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

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const finalHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string> | undefined),
  };

  if (auth) {
    const token = getToken();
    if (token) finalHeaders["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, { ...rest, headers: finalHeaders });

  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const body = await response.json();
      message =
        typeof body.detail === "string"
          ? body.detail
          : typeof body.detail?.mensaje === "string"
            ? body.detail.mensaje
            : JSON.stringify(body.detail);
    } catch {
      // sin body JSON (ej. 422 de FastAPI sin content-type esperado) — se
      // deja el mensaje genérico.
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

/** Descarga un archivo autenticado (reportes) y lo guarda con el nombre que
 * manda el backend en Content-Disposition. */
export async function downloadFile(path: string): Promise<void> {
  const token = getToken();
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError(response.status, `Error ${response.status}`);
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "reporte";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string }>("/api/v1/auth/login", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ email, password }),
    }),

  listCompanies: () => request<Company[]>("/api/v1/companies"),

  createCompany: (
    nombre: string,
    nit: string,
    ambiente: CompanyAmbiente,
    adminEmail: string,
    efipay?: EfipayCredentials
  ) =>
    request<CompanyCreated>("/api/v1/companies", {
      method: "POST",
      body: JSON.stringify({ nombre, nit, ambiente, admin_email: adminEmail, ...efipay }),
    }),

  getCompany: (empresaId: string) => request<Company>(`/api/v1/companies/${empresaId}`),

  // Irreversible — confirmNombre tiene que matchear exacto company.nombre,
  // el backend lo vuelve a validar (ver DELETE /companies/{id}).
  deleteCompany: (empresaId: string, confirmNombre: string) =>
    request<void>(
      `/api/v1/companies/${empresaId}?confirm_nombre=${encodeURIComponent(confirmNombre)}`,
      { method: "DELETE" }
    ),

  updateCompanyAmbiente: (empresaId: string, ambiente: CompanyAmbiente) =>
    request<Company>(`/api/v1/companies/${empresaId}/ambiente`, {
      method: "PATCH",
      body: JSON.stringify({ ambiente }),
    }),

  updateCompanyEfipay: (empresaId: string, efipay: EfipayCredentials) =>
    request<Company>(`/api/v1/companies/${empresaId}/efipay`, {
      method: "PATCH",
      body: JSON.stringify(efipay),
    }),

  listCompanyUsers: (empresaId: string) =>
    request<CompanyUser[]>(`/api/v1/companies/${empresaId}/users`),

  createCompanyUser: (empresaId: string, email: string, rol: UserRole = "empresa_admin") =>
    request<CompanyUserCreated>(`/api/v1/companies/${empresaId}/users`, {
      method: "POST",
      body: JSON.stringify({ email, rol }),
    }),

  updateCompanyUser: (
    empresaId: string,
    userId: string,
    payload: { email?: string; rol?: UserRole }
  ) =>
    request<CompanyUser>(`/api/v1/companies/${empresaId}/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  resetCompanyUserPassword: (empresaId: string, userId: string) =>
    request<{ email: string; temp_password: string }>(
      `/api/v1/companies/${empresaId}/users/${userId}/reset-password`,
      { method: "POST" }
    ),

  // Irreversible — confirmEmail tiene que matchear exacto el email del
  // usuario, el backend lo revalida (ver DELETE /companies/{id}/users/{id}).
  deleteCompanyUser: (empresaId: string, userId: string, confirmEmail: string) =>
    request<void>(
      `/api/v1/companies/${empresaId}/users/${userId}?confirm_email=${encodeURIComponent(confirmEmail)}`,
      { method: "DELETE" }
    ),

  listApiKeys: (empresaId: string) =>
    request<ApiKey[]>(`/api/v1/companies/${empresaId}/api-keys`),

  createApiKey: (empresaId: string, label: string) =>
    request<ApiKeyCreated>(`/api/v1/companies/${empresaId}/api-keys`, {
      method: "POST",
      body: JSON.stringify({ label }),
    }),

  listDevices: (empresaId: string) =>
    request<Device[]>(`/api/v1/companies/${empresaId}/devices`),

  createDevice: (empresaId: string, tipo: DeviceTipo, ubicacion: string) =>
    request<Device>(`/api/v1/companies/${empresaId}/devices`, {
      method: "POST",
      body: JSON.stringify({ tipo, ubicacion: ubicacion || null }),
    }),

  linkEnrollment: (empresaId: string, codigo: string, tipo: DeviceTipo, ubicacion: string) =>
    request<Device>(`/api/v1/companies/${empresaId}/enrollments/link`, {
      method: "POST",
      body: JSON.stringify({ codigo, tipo, ubicacion: ubicacion || null }),
    }),

  // Irreversible — confirmId tiene que ser el UUID completo del device
  // (ver DELETE /companies/{id}/devices/{id}, el backend lo revalida).
  deleteCompanyDevice: (empresaId: string, deviceId: string, confirmId: string) =>
    request<void>(
      `/api/v1/companies/${empresaId}/devices/${deviceId}?confirm_id=${encodeURIComponent(confirmId)}`,
      { method: "DELETE" }
    ),

  listAllDevices: () => request<DeviceWithCompany[]>("/api/v1/admin/devices"),

  listPricingPlans: (empresaId: string) =>
    request<PricingPlan[]>(`/api/v1/companies/${empresaId}/pricing-plans`),

  createPricingPlan: (
    empresaId: string,
    payload: {
      device_id: string | null;
      nombre: string;
      modalidad: PricingModalidad;
      valor: number;
      precio_centavos: number;
      descripcion?: string | null;
    }
  ) =>
    request<PricingPlan>(`/api/v1/companies/${empresaId}/pricing-plans`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updatePricingPlan: (
    empresaId: string,
    planId: string,
    payload: Partial<{
      nombre: string;
      modalidad: PricingModalidad;
      valor: number;
      precio_centavos: number;
      descripcion: string | null;
    }>
  ) =>
    request<PricingPlan>(`/api/v1/companies/${empresaId}/pricing-plans/${planId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deletePricingPlan: (empresaId: string, planId: string) =>
    request<void>(`/api/v1/companies/${empresaId}/pricing-plans/${planId}`, {
      method: "DELETE",
    }),

  getCompanyStats: (empresaId: string) =>
    request<CompanyStats>(`/api/v1/companies/${empresaId}/stats`),

  listSubscriptionPlans: () => request<SubscriptionPlan[]>("/api/v1/subscription-plans"),

  createSubscriptionPlan: (
    nombre: string,
    precioMensualCentavos: number,
    incluyeSoporte: boolean,
    maxDevices: number
  ) =>
    request<SubscriptionPlan>("/api/v1/subscription-plans", {
      method: "POST",
      body: JSON.stringify({
        nombre,
        precio_mensual_centavos: precioMensualCentavos,
        incluye_soporte: incluyeSoporte,
        max_devices: maxDevices,
      }),
    }),

  getCompanySubscription: (empresaId: string) =>
    request<CompanySubscription | null>(`/api/v1/companies/${empresaId}/subscription`),

  createCompanySubscription: (empresaId: string, planId: string) =>
    request<CompanySubscription>(`/api/v1/companies/${empresaId}/subscription`, {
      method: "POST",
      body: JSON.stringify({ plan_id: planId }),
    }),

  listInvoices: (empresaId: string) =>
    request<PlatformInvoice[]>(`/api/v1/companies/${empresaId}/invoices`),

  payInvoice: (empresaId: string, invoiceId: string) =>
    request<PlatformInvoice>(`/api/v1/companies/${empresaId}/invoices/${invoiceId}/pay`, {
      method: "POST",
    }),

  // --- Portal self-service de la empresa logueada — nunca reciben un
  // empresa_id, sale del JWT del lado del backend (ver app/api/v1/me.py) ---
  getMyCompany: () => request<MeCompany>("/api/v1/me/company"),

  listMyDevices: () => request<Device[]>("/api/v1/me/devices"),

  createMyDevice: (tipo: DeviceTipo, ubicacion: string) =>
    request<Device>("/api/v1/me/devices", {
      method: "POST",
      body: JSON.stringify({ tipo, ubicacion: ubicacion || null }),
    }),

  linkMyEnrollment: (codigo: string, tipo: DeviceTipo, ubicacion: string) =>
    request<Device>("/api/v1/me/enrollments/link", {
      method: "POST",
      body: JSON.stringify({ codigo, tipo, ubicacion: ubicacion || null }),
    }),

  listMyPricingPlans: () => request<PricingPlan[]>("/api/v1/me/pricing-plans"),

  createMyPricingPlan: (payload: {
    device_id: string | null;
    nombre: string;
    modalidad: PricingModalidad;
    valor: number;
    precio_centavos: number;
    descripcion?: string | null;
  }) =>
    request<PricingPlan>("/api/v1/me/pricing-plans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateMyPricingPlan: (
    planId: string,
    payload: Partial<{
      nombre: string;
      modalidad: PricingModalidad;
      valor: number;
      precio_centavos: number;
      descripcion: string | null;
    }>
  ) =>
    request<PricingPlan>(`/api/v1/me/pricing-plans/${planId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteMyPricingPlan: (planId: string) =>
    request<void>(`/api/v1/me/pricing-plans/${planId}`, { method: "DELETE" }),

  getMyStats: () => request<CompanyStats>("/api/v1/me/stats"),

  updateMyDevicePulse: (deviceId: string, pulsoMs: number | null, pulsoGapMs: number | null) =>
    request<Device>(`/api/v1/me/devices/${deviceId}`, {
      method: "PATCH",
      body: JSON.stringify({ pulso_ms: pulsoMs, pulso_gap_ms: pulsoGapMs }),
    }),

  // Irreversible — confirmId tiene que ser el UUID completo del device
  // (ver DELETE /me/devices/{id}, el backend lo revalida).
  setMyDeviceSede: (deviceId: string, sede: string | null) =>
    request<Device[]>(`/api/v1/me/devices/${deviceId}/sede`, { method: "PATCH", body: JSON.stringify({ sede }) }),
  setCompanyDeviceSede: (empresaId: string, deviceId: string, sede: string | null) =>
    request<Device[]>(`/api/v1/companies/${empresaId}/devices/${deviceId}/sede`, {
      method: "PATCH",
      body: JSON.stringify({ sede }),
    }),
  addMySecondMachine: (deviceId: string, tipo: DeviceTipo, ubicacion: string) =>
    request<Device>(`/api/v1/me/devices/${deviceId}/segunda-maquina`, {
      method: "POST",
      body: JSON.stringify({ tipo, ubicacion: ubicacion || null }),
    }),
  addCompanySecondMachine: (empresaId: string, deviceId: string, tipo: DeviceTipo, ubicacion: string) =>
    request<Device>(`/api/v1/companies/${empresaId}/devices/${deviceId}/segunda-maquina`, {
      method: "POST",
      body: JSON.stringify({ tipo, ubicacion: ubicacion || null }),
    }),
  deleteMyDevice: (deviceId: string, confirmId: string) =>
    request<void>(`/api/v1/me/devices/${deviceId}?confirm_id=${encodeURIComponent(confirmId)}`, {
      method: "DELETE",
    }),

  updateCompanyDevicePulse: (
    empresaId: string,
    deviceId: string,
    pulsoMs: number | null,
    pulsoGapMs: number | null
  ) =>
    request<Device>(`/api/v1/companies/${empresaId}/devices/${deviceId}`, {
      method: "PATCH",
      body: JSON.stringify({ pulso_ms: pulsoMs, pulso_gap_ms: pulsoGapMs }),
    }),

  // --- Lab (super-admin) — probar el flujo completo contra un dispositivo
  // real sin necesitar una API key ni un cliente de verdad ---
  listDeviceLabPricingPlans: (deviceId: string) =>
    request<PricingPlan[]>(`/api/v1/admin/devices/${deviceId}/pricing-plans`),

  createLabTestSession: (deviceId: string, pricingPlanId: string) =>
    request<{ checkout_url: string; qr_token: string }>(
      `/api/v1/admin/devices/${deviceId}/test-session`,
      { method: "POST", body: JSON.stringify({ pricing_plan_id: pricingPlanId }) }
    ),

  // --- Arrendatarios y wallet (portal de empresa) ---
  listEndUsers: (params: { q?: string; estado?: EndUserEstado } = {}) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.estado) qs.set("estado", params.estado);
    const suffix = qs.toString() ? `?${qs}` : "";
    return request<EndUser[]>(`/api/v1/me/end-users${suffix}`);
  },
  getEndUser: (id: string) => request<EndUserDetail>(`/api/v1/me/end-users/${id}`),
  createEndUser: (payload: EndUserInput & { password?: string }) =>
    request<EndUserCreated>("/api/v1/me/end-users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateEndUser: (id: string, payload: EndUserInput) =>
    request<EndUser>(`/api/v1/me/end-users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  approveEndUser: (id: string) =>
    request<EndUser>(`/api/v1/me/end-users/${id}/aprobar`, { method: "POST" }),
  rejectEndUser: (id: string) =>
    request<EndUser>(`/api/v1/me/end-users/${id}/rechazar`, { method: "POST" }),
  resetEndUserPassword: (id: string) =>
    request<{ password_temporal: string }>(`/api/v1/me/end-users/${id}/reset-password`, {
      method: "POST",
    }),
  deleteEndUser: (id: string) =>
    request<void>(`/api/v1/me/end-users/${id}`, { method: "DELETE" }),
  adjustEndUserBalance: (id: string, montoCentavos: number, motivo: string) =>
    request<WalletMovimiento>(`/api/v1/me/end-users/${id}/ajustes`, {
      method: "POST",
      body: JSON.stringify({ monto_centavos: montoCentavos, motivo }),
    }),
  setMyInicioCiclo: (inicio_qr: boolean, inicio_app: boolean) =>
    request<{ inicio_qr: boolean; inicio_app: boolean }>("/api/v1/me/inicio-ciclo", {
      method: "PATCH",
      body: JSON.stringify({ inicio_qr, inicio_app }),
    }),
  setMyRegistroAbierto: (registroAbierto: boolean) =>
    request<{ registro_abierto: boolean }>("/api/v1/me/registro", {
      method: "PATCH",
      body: JSON.stringify({ registro_abierto: registroAbierto }),
    }),
};

export async function apiHealthCheck(): Promise<boolean> {
  try {
    const response = await fetch(`${apiBaseUrl()}/api/v1/health`);
    return response.ok;
  } catch {
    return false;
  }
}
