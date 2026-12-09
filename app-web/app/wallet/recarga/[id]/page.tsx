"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { Confeti } from "@/components/Confeti";
import { Liquido } from "@/components/Liquido";
import { api } from "@/lib/api";
import { pesos } from "@/lib/format";
import { useSesion } from "@/lib/sesion";

const ESPERA_MAX = 3 * 60_000;

/** Vuelta de la pasarela (approved/rejected/pending URL de Efí Pay). Se
 * consulta la recarga hasta que se resuelva: la API le pregunta a Efí Pay. */
export default function RecargaEstado({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { me } = useSesion();
  const [desde] = useState(() => Date.now());
  const r = useQuery({
    queryKey: ["recarga", id],
    queryFn: () => api.recarga(id),
    enabled: !!me,
    refetchInterval: (q) => (q.state.data?.estado === "pendiente" && Date.now() - desde < ESPERA_MAX ? 2500 : false),
  });
  const estado = r.data?.estado;
  const aprobada = estado === "aprobada";
  useEffect(() => {
    if (aprobada) {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["wallet"] });
    }
  }, [aprobada, qc]);
  const agotado = estado === "pendiente" && Date.now() - desde >= ESPERA_MAX;

  return (
    <main className="app" style={{ background: aprobada ? "#0E2A3B" : undefined, color: aprobada ? "#fff" : undefined, transition: "background .6s" }}>
      {aprobada && <Confeti />}
      <div className="cuerpo" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", gap: 16, padding: "40px 28px" }}>
        <div style={{ position: "relative", width: 150, height: 150, borderRadius: "50%", overflow: "hidden", background: aprobada ? "#163B50" : "#0E2A3B", boxShadow: "0 0 0 6px rgba(59,208,227,.18)" }}>
          <Liquido nivel={aprobada ? 78 : 30} />
          {aprobada && (
            <span style={{ position: "absolute", inset: 0, zIndex: 2, display: "grid", placeItems: "center", animation: "pop .6s .3s both" }}>
              <svg width="64" height="64" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          )}
        </div>
        {!r.data && <span className="disp t24">Un momento...</span>}
        {estado === "pendiente" && !agotado && (
          <>
            <span className="disp t30">Confirmando tu pago</span>
            <span className="sub">Esto toma unos segundos. No cierres la app.</span>
            <div className="barra">
              <i />
            </div>
          </>
        )}
        {aprobada && r.data && (
          <>
            <span style={{ font: "700 14px var(--f-body)", color: "#3BD0E3", animation: "up .5s .2s both" }}>Recarga confirmada</span>
            <span className="disp" style={{ fontSize: 54, letterSpacing: "-.02em", animation: "pop .6s .3s both" }}>
              +{pesos(r.data.monto_centavos)}
            </span>
            <span style={{ font: "600 15px var(--f-body)", color: "#C9E6EE", animation: "up .5s .4s both" }}>
              Nuevo saldo <b style={{ color: "#fff" }}>{pesos(r.data.saldo_centavos)}</b>
            </span>
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10, marginTop: 20, animation: "up .5s .5s both" }}>
              <Link href="/escanear" className="btn cian">
                Lavar ahora
              </Link>
              <Link href="/wallet" className="link" style={{ color: "#3BD0E3" }}>
                Ir a mi wallet
              </Link>
            </div>
          </>
        )}
        {(estado === "rechazada" || estado === "expirada" || agotado) && (
          <>
            <span className="disp t30">{agotado ? "El pago sigue en proceso" : "El pago no se completó"}</span>
            <span className="sub" style={{ lineHeight: 1.5 }}>
              {agotado
                ? "El banco todavía no lo confirma. Te avisaremos apenas se acredite; puedes revisar tu wallet en unos minutos."
                : "No se cobró nada y tu saldo sigue igual. Puedes intentarlo de nuevo."}
            </span>
            <span className="pill verde">Tu saldo: {pesos(r.data?.saldo_centavos ?? 0)}</span>
            <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
              <Link href={agotado ? "/wallet" : "/wallet/recargar"} className="btn">
                {agotado ? "Ir a mi wallet" : "Intentar de nuevo"}
              </Link>
            </div>
          </>
        )}
        {r.isError && (
          <>
            <span className="disp t24">No encontramos esta recarga</span>
            <Link href="/wallet" className="btn">
              Ir a mi wallet
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
