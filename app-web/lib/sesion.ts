"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";

/** Para páginas que requieren sesión: si no hay token, a /ingresar y de
 * vuelta acá después. Devuelve el perfil (con saldo). */
export function useSesion() {
  const router = useRouter();
  const [hayToken, setHayToken] = useState<boolean | null>(null);
  useEffect(() => {
    const t = !!getToken();
    setHayToken(t);
    if (!t) router.replace(`/ingresar?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [router]);
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, enabled: hayToken === true });
  return { me: me.data, cargando: hayToken !== true || me.isLoading, error: me.error };
}

/** Para ingresar/registro: si ya hay sesión, al inicio. */
export function useSinSesion(destino = "/") {
  const router = useRouter();
  useEffect(() => {
    if (getToken()) router.replace(destino);
  }, [router, destino]);
}
