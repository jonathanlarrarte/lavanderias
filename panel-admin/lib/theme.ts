"use client";

import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "qr-pagos-theme";

function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  return window.localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
}

/** Tema del panel nuevo (`.adm`, ver app/design-system.css) — switch manual
 * persistido en localStorage, no sigue prefers-color-scheme del SO.
 * Arranca en "dark" en el primer render (server y cliente coinciden, sin
 * flash) y se sincroniza con lo guardado recién en el efecto — un salto de
 * tema al cargar es aceptable acá, es una consola interna, no una landing. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(readStoredTheme());
    function onStorage(e: StorageEvent) {
      if (e.key === STORAGE_KEY) setTheme(e.newValue === "light" ? "light" : "dark");
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      window.localStorage.setItem(STORAGE_KEY, next);
      return next;
    });
  }, []);

  return [theme, toggleTheme];
}
