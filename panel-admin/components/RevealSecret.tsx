"use client";

import { useState } from "react";

/** Caja "se muestra una sola vez" para contraseñas temporales y API keys —
 * mismo valor en pantalla, nunca recuperable después (ver endpoints que
 * generan CompanyCreated/CompanyUserCreated/ApiKeyCreated en api-core). Sin
 * el checkbox de "ya la guardé" del diseño original: exigir ese gate
 * cambiaría el flujo de cierre en 3+ lugares que ya la usan — se deja para
 * una iteración aparte si hace falta de verdad. */
export function RevealSecret({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard puede fallar (permisos, contexto no seguro) — el valor
      // sigue visible en pantalla para copiar a mano.
    }
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="eyebrow">{label}</div>
      <div className="secret">
        <span>{value}</span>
        <button
          type="button"
          className="btn btn-s"
          style={{ background: "transparent", color: "var(--code-ink)", borderColor: "rgba(255,255,255,.3)" }}
          onClick={handleCopy}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <div className="al al-w">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
        </svg>
        Es la única vez que se muestra. Si la perdés, vas a tener que generar una nueva.
      </div>
    </div>
  );
}
