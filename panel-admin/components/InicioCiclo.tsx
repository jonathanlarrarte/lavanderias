"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { MeCompany } from "@/lib/types";

type Clave = "inicio_qr" | "inicio_app";

const OPCIONES: { clave: Clave; titulo: string; texto: string }[] = [
  {
    clave: "inicio_qr",
    titulo: "Escaneando el QR",
    texto: "El arrendatario escanea el QR de la pantalla (o escribe el código de la máquina). Asegura que esté frente a la máquina.",
  },
  {
    clave: "inicio_app",
    titulo: "Desde la lista de la app",
    texto: "Puede pagar tocando la máquina en la pantalla de inicio de la app, sin escanear (incluso desde su casa).",
  },
];

/** Cómo pueden iniciar un ciclo los arrendatarios. Siempre queda al menos
 *  una opción activa; antes de cobrar, la app siempre pide confirmación. */
export function InicioCiclo({ company, esAdmin }: { company: MeCompany; esAdmin: boolean }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const mut = useMutation({
    mutationFn: (v: Record<Clave, boolean>) => api.setMyInicioCiclo(v.inicio_qr, v.inicio_app),
    onSuccess: () => {
      setError(null);
      qc.invalidateQueries({ queryKey: ["me", "company"] });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "No se pudo guardar"),
  });
  const valores: Record<Clave, boolean> = { inicio_qr: company.inicio_qr, inicio_app: company.inicio_app };
  const activas = Number(valores.inicio_qr) + Number(valores.inicio_app);

  return (
    <section className="card" aria-label="Cómo se inicia un ciclo" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <div className="strong">Cómo se inicia un ciclo en la app</div>
        <p className="hint" style={{ margin: "4px 0 0" }}>
          Activa una o ambas. Siempre queda al menos una. Antes de cobrar, la app siempre pregunta
          &quot;¿Ya metiste la ropa?&quot;.
        </p>
      </div>
      {OPCIONES.map((o) => {
        const on = valores[o.clave];
        const ultima = on && activas === 1;
        return (
          <div key={o.clave} className="row" style={{ justifyContent: "space-between", gap: 14, alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <div className="strong" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {o.titulo}
                {o.clave === "inicio_qr" && <span className="small muted">(recomendado)</span>}
              </div>
              <div className="small muted">{o.texto}</div>
              {ultima && <div className="hint">Es la única activa: activa la otra para poder apagarla.</div>}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={o.titulo}
              disabled={!esAdmin || ultima || mut.isPending}
              onClick={() => mut.mutate({ ...valores, [o.clave]: !on })}
              style={{
                flex: "none", width: 48, height: 28, borderRadius: 999, border: "none", padding: 3,
                background: on ? "var(--ok)" : "rgba(255,255,255,.18)", cursor: !esAdmin || ultima ? "not-allowed" : "pointer",
                opacity: !esAdmin || ultima ? 0.6 : 1, transition: "background .2s",
              }}
            >
              <span style={{ display: "block", width: 22, height: 22, borderRadius: "50%", background: "#fff", transform: on ? "translateX(20px)" : "none", transition: "transform .2s" }} />
            </button>
          </div>
        );
      })}
      {error && <div className="small" style={{ color: "var(--err)" }}>{error}</div>}
    </section>
  );
}
