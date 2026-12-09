"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Cabecera } from "@/components/Cabecera";
import { Liquido, nivelDe } from "@/components/Liquido";
import { Maquina } from "@/components/Maquina";
import { Nav } from "@/components/Nav";
import { api } from "@/lib/api";
import { cuando, pesos } from "@/lib/format";
import { useSesion } from "@/lib/sesion";
import type { Movimiento } from "@/lib/types";

type Tab = "todo" | "recargas" | "usos";

function Fila({ m, i }: { m: Movimiento; i: number }) {
  const uso = m.tipo === "uso";
  const seca = m.device_tipo === "secadora";
  const titulo = uso ? m.concepto : m.tipo === "ajuste" ? "Ajuste de saldo" : m.concepto;
  const sub = [uso ? m.detalle : m.tipo === "ajuste" ? m.detalle : null, cuando(m.created_at)].filter(Boolean).join(" · ");
  const color = m.monto_centavos > 0 ? "#0B6240" : seca ? "#8A3416" : "#0A5570";
  return (
    <div className="mov" style={{ animation: `up .35s ${Math.min(i, 8) * 0.04}s ease-out both` }}>
      <div className="mov-ic" style={{ background: m.monto_centavos > 0 ? "#DCF5EA" : seca ? "#FFF1EA" : "#EAF5F8" }}>
        {uso ? (
          <Maquina tipo={seca ? "secadora" : "lavadora"} estado="icon" ancho={24} quieta />
        ) : (
          <span style={{ font: "800 22px var(--f-body)", color: m.monto_centavos > 0 ? "#0B6240" : "#0A5570", lineHeight: 1 }}>{m.monto_centavos > 0 ? "+" : "−"}</span>
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span className="mov-t" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {titulo}
        </span>
        <span className="mov-s" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {sub}
        </span>
      </div>
      <span className="mov-m" style={{ color }}>
        {pesos(m.monto_centavos, true)}
      </span>
    </div>
  );
}

export default function WalletPage() {
  const { me } = useSesion();
  const [tab, setTab] = useState<Tab>("todo");
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: api.wallet, enabled: !!me });
  const maquinas = useQuery({ queryKey: ["maquinas"], queryFn: api.maquinas, enabled: !!me });
  const saldo = wallet.data?.saldo_centavos ?? me?.saldo_centavos ?? 0;
  const precios = (maquinas.data ?? []).flatMap((m) => m.planes.filter(() => m.tipo === "lavadora").map((p) => p.precio_centavos));
  const masBarato = precios.length ? Math.min(...precios) : null;
  const alcanza = masBarato ? Math.floor(saldo / masBarato) : null;
  const movs = (wallet.data?.movimientos ?? []).filter((m) => tab === "todo" || (tab === "recargas" ? m.monto_centavos > 0 : m.monto_centavos < 0));

  return (
    <main className="app con-nav">
      <Cabecera me={me} titulo="Tu wallet" />
      <div style={{ padding: "18px 20px 0" }}>
        <div className="entra" style={{ position: "relative", height: 228, borderRadius: 30, background: "#0E2A3B", overflow: "hidden" }}>
          <Liquido nivel={nivelDe(saldo)} />
          <div style={{ position: "relative", zIndex: 2, height: "100%", padding: "22px 24px", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ font: "600 14px var(--f-body)", color: "#3BD0E3" }}>Saldo disponible</span>
              <span style={{ font: "700 11px var(--f-body)", letterSpacing: ".1em", color: "#fff", border: "1.5px solid rgba(255,255,255,.35)", padding: "3px 8px", borderRadius: 999 }}>COP</span>
            </div>
            <span className="disp" style={{ fontSize: 56, lineHeight: 1.05, color: "#fff", letterSpacing: "-.02em", marginTop: 8 }}>
              {me || wallet.data ? pesos(saldo) : "—"}
            </span>
            <span style={{ font: "500 14px var(--f-body)", color: "#C9E6EE", marginTop: 4 }}>
              {alcanza === null ? " " : alcanza === 0 ? "Recarga para tu próximo lavado" : `Alcanza para ${alcanza} lavado${alcanza === 1 ? "" : "s"}`}
            </span>
            <div style={{ marginTop: "auto", display: "flex", justifyContent: "flex-end" }}>
              <Link
                href="/wallet/recargar"
                style={{ height: 44, padding: "0 20px", borderRadius: 999, background: "#fff", color: "#0E2A3B", font: "700 15px var(--f-body)", display: "flex", alignItems: "center", gap: 8, textDecoration: "none" }}
              >
                <span style={{ fontSize: 20, lineHeight: 1 }}>+</span>Recargar
              </Link>
            </div>
          </div>
        </div>
      </div>
      <div style={{ padding: "22px 20px 10px" }}>
        <div className="seg" role="tablist">
          {(
            [
              ["todo", "Todo"],
              ["recargas", "Recargas"],
              ["usos", "Usos"],
            ] as const
          ).map(([id, l]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div style={{ padding: "4px 20px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
        {wallet.isLoading && [0, 1, 2].map((i) => <div key={i} className="esqueleto" style={{ height: 68 }} />)}
        {!wallet.isLoading && movs.length === 0 && (
          <p className="sub" style={{ textAlign: "center", padding: "24px 0" }}>
            {tab === "todo" ? "Todavía no tienes movimientos. ¡Haz tu primera recarga!" : "Nada por aquí todavía."}
          </p>
        )}
        {movs.map((m, i) => (
          <Fila key={m.id} m={m} i={i} />
        ))}
      </div>
      <Nav />
    </main>
  );
}
