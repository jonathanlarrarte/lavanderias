"use client";

import { useEffect, useState } from "react";

/** Hora actual que se refresca cada `ms` (cuentas regresivas). */
export function useAhora(ms = 1000): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return ahora;
}

export function restante(finIso: string, ahora: number): string {
  const s = Math.max(0, Math.round((new Date(finIso).getTime() - ahora) / 1000));
  const m = Math.floor(s / 60);
  return m >= 1 ? `${m} min` : `${s} s`;
}
