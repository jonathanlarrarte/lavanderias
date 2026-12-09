import type { Ciclo, Empresa, Enlace, Maquina, Me, Recarga, Token, Wallet } from "@/lib/types";

const TOKEN_KEY = "spinpay_app_token";

// NEXT_PUBLIC_API_URL se hornea en build (ver Dockerfile). Sin ella, la API
// se busca en el mismo host, puerto 8000 (desarrollo local).
function apiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") return `http://${window.location.hostname}:8000`;
  return "http://localhost:8000";
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  codigo: string | null;
  detalle: Record<string, unknown> | null;
  constructor(status: number, message: string, codigo: string | null, detalle: Record<string, unknown> | null) {
    super(message);
    this.status = status;
    this.codigo = codigo;
    this.detalle = detalle;
  }
}

/** Mensaje legible de un error de FastAPI: string, {mensaje} o lista de
 * errores de validación. */
function mensajeDe(detail: unknown, status: number): string {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "mensaje" in detail) return String((detail as { mensaje: unknown }).mensaje);
  if (Array.isArray(detail) && detail[0]?.msg) {
    const campo = detail[0].loc?.[detail[0].loc.length - 1];
    if (campo === "password" || campo === "nueva") return "La contraseña debe tener al menos 8 caracteres.";
    if (campo === "email") return "Revisa el email: no parece válido.";
    if (campo === "monto_centavos") return "El monto está fuera del rango permitido.";
    return "Revisa los datos del formulario.";
  }
  return status >= 500 ? "Tuvimos un problema. Intenta de nuevo en un momento." : `Error ${status}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}/api/v1${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError(0, "Sin conexión. Revisa tu internet e intenta de nuevo.", "sin_red", null);
  }

  if (!response.ok) {
    let detail: unknown = null;
    try {
      detail = (await response.json()).detail;
    } catch {
      // sin JSON
    }
    const obj = detail && typeof detail === "object" && !Array.isArray(detail) ? (detail as Record<string, unknown>) : null;
    // Token vencido o cuenta suspendida: fuera de la sesión.
    if (response.status === 401 && token && !path.startsWith("/app/login")) {
      clearToken();
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/ingresar")) {
        window.location.href = `/ingresar?next=${encodeURIComponent(window.location.pathname)}`;
      }
    }
    throw new ApiError(response.status, mensajeDe(detail, response.status), (obj?.codigo as string) ?? null, obj);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  empresas: () => request<Empresa[]>("/app/empresas"),
  registro: (body: {
    empresa_id: string;
    nombre: string;
    email: string;
    celular?: string | null;
    apartamento?: string | null;
    password: string;
  }) => post<{ estado: string; mensaje: string }>("/app/registro", body),
  login: (email: string, password: string, empresa_id?: string) =>
    post<Token>("/app/login", { email, password, ...(empresa_id ? { empresa_id } : {}) }),
  olvido: (email: string) => post<{ mensaje: string }>("/app/password/olvido", { email }),
  enlace: (t: string) => request<Enlace>(`/app/password/enlace?t=${encodeURIComponent(t)}`),
  restablecer: (token: string, password: string) => post<Token>("/app/password/restablecer", { token, password }),

  me: () => request<Me>("/app/me"),
  updateMe: (body: Partial<Pick<Me, "nombre" | "celular" | "apartamento" | "avisar_fin_ciclo" | "recibos_email">>) =>
    request<Me>("/app/me", { method: "PATCH", body: JSON.stringify(body) }),
  cambiarPassword: (actual: string, nueva: string) => post<void>("/app/me/password", { actual, nueva }),

  wallet: () => request<Wallet>("/app/wallet"),
  recargar: (monto_centavos: number) => post<Recarga>("/app/wallet/recargas", { monto_centavos }),
  recarga: (id: string) => request<Recarga>(`/app/wallet/recargas/${id}`),

  maquinas: () => request<Maquina[]>("/app/maquinas"),
  maquina: (ref: string) => request<Maquina>(`/app/maquinas/${encodeURIComponent(ref)}`),
  iniciar: (ref: string, plan_id: string, origen: "qr" | "app") =>
    post<Ciclo>(`/app/maquinas/${encodeURIComponent(ref)}/iniciar`, { plan_id, origen }),
  cicloActivo: () => request<Ciclo | null>("/app/ciclos/activo"),
  retirar: (sessionId: string) => post<void>(`/app/ciclos/${sessionId}/retirar`),
};
