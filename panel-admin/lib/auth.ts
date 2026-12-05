"use client";

const TOKEN_KEY = "pqr_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

export type UserRole = "super_admin" | "empresa_admin" | "operador";

export interface UserClaims {
  sub: string;
  empresa_id: string | null;
  rol: UserRole;
}

// Decodificado sin verificar — es solo para decidir a dónde navegar en el
// browser (qué sidebar mostrar, a qué home mandar). El backend vuelve a
// verificar la firma real en cada request; esto nunca es la fuente de
// autorización, es puramente para no mostrarle a un empresa_admin el menú
// de super-admin mientras espera el primer request que le confirme el 403.
export function getUserClaims(): UserClaims | null {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as UserClaims;
  } catch {
    return null;
  }
}
