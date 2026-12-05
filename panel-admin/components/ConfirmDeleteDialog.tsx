"use client";

import { useState } from "react";
import { useTheme } from "@/lib/theme";

/**
 * Confirmación estilo "escribí el nombre para borrar" (mismo patrón que
 * GitHub para borrar un repo) — el botón de borrar queda deshabilitado
 * hasta que lo tipeado matchee EXACTO `confirmPhrase`. El backend valida
 * lo mismo de nuevo (nunca confía solo en este gate del cliente) — ver
 * DELETE /companies/{id} y DELETE /companies/{id}/devices/{id} en
 * api-core.
 *
 * Se renderiza con su propio wrapper `.adm` + tema — se invoca desde
 * páginas ya migradas (dentro de otro `.adm`) y desde páginas que todavía
 * no (mi-empresa), así que no puede depender de un `.adm` ancestro.
 */
export function ConfirmDeleteDialog({
  title,
  description,
  confirmPhrase,
  confirmLabel = "Escribí esto para confirmar",
  confirmButtonLabel = "Borrar definitivamente",
  onConfirm,
  onClose,
  pending,
  error,
}: {
  title: string;
  description: string;
  confirmPhrase: string;
  confirmLabel?: string;
  confirmButtonLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  pending: boolean;
  error: string | null;
}) {
  const [theme] = useTheme();
  const [typed, setTyped] = useState("");
  const matches = typed === confirmPhrase;

  return (
    <div className="adm" data-theme={theme}>
      <div className="stage" style={{ position: "fixed", inset: 0, zIndex: 50 }} onClick={onClose}>
        <div className="modal" role="dialog" aria-labelledby="confirm-del-title" onClick={(e) => e.stopPropagation()}>
          <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start", gap: 14 }}>
            <span
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                background: "var(--err-soft)",
                color: "var(--err)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "none",
              }}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
              </svg>
            </span>
            <div>
              <h2 id="confirm-del-title" style={{ fontSize: 20, fontWeight: 700 }}>
                {title}
              </h2>
              <p className="muted" style={{ marginTop: 6, fontSize: 14, lineHeight: 1.5 }}>
                {description}
              </p>
            </div>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="confirm-del-input">
              {confirmLabel}
            </label>
            <div className="code" style={{ padding: "10px 14px" }}>
              {confirmPhrase}
            </div>
            <input
              id="confirm-del-input"
              autoFocus
              className="inp mono"
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches && !pending) onConfirm();
              }}
              placeholder="Pegá o escribí acá"
            />
          </div>

          {error && (
            <div className="al al-e" role="alert">
              {error}
            </div>
          )}

          <div className="row" style={{ justifyContent: "flex-end", gap: 12 }}>
            <button type="button" className="btn btn-s" onClick={onClose} disabled={pending}>
              Cancelar
            </button>
            <button
              type="button"
              className={`btn btn-ds${!matches || pending ? " off" : ""}`}
              onClick={onConfirm}
              disabled={!matches || pending}
            >
              {pending ? "Borrando..." : confirmButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
