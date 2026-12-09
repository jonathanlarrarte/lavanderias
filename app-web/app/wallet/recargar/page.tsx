"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Liquido, nivelDe } from "@/components/Liquido";
import { api, ApiError } from "@/lib/api";
import { pesos } from "@/lib/format";
import { useSesion } from "@/lib/sesion";

const MIN = 5_000;
const MAX = 2_000_000;
const OPCIONES = [20_000, 50_000, 100_000];

export default function Recargar() {
  const router = useRouter();
  const qc = useQueryClient();
  const { me } = useSesion();
  const [monto, setMonto] = useState<number | "otro">(50_000);
  const [otro, setOtro] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saliendo, setSaliendo] = useState(false);

  const valor = monto === "otro" ? Number(otro.replace(/\D/g, "")) || 0 : monto;
  const valido = valor >= MIN && valor <= MAX;
  const saldo = me?.saldo_centavos ?? 0;

  async function continuar() {
    setError(null);
    setSaliendo(true);
    try {
      const r = await api.recargar(valor * 100);
      if (r.redirect_url) {
        window.location.href = r.redirect_url; // pasarela de Efí Pay; vuelve a /wallet/recarga/{id}
        return;
      }
      qc.invalidateQueries({ queryKey: ["me"] });
      router.replace(`/wallet/recarga/${r.id}`);
    } catch (err) {
      setSaliendo(false);
      setError(err instanceof ApiError ? err.message : "No pudimos iniciar la recarga.");
    }
  }

  return (
    <main className="app">
      <div className="top">
        <Link href="/wallet" className="atras" aria-label="Volver">
          ‹
        </Link>
        <h1 className="disp t24">Recargar saldo</h1>
      </div>
      <div style={{ padding: "20px 20px 0" }}>
        <div className="entra" style={{ position: "relative", height: 200, borderRadius: 30, background: "#0E2A3B", overflow: "hidden" }}>
          <Liquido nivel={nivelDe(saldo + (valido ? valor * 100 : 0))} />
          <div style={{ position: "relative", zIndex: 2, padding: "20px 24px", display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ font: "600 14px var(--f-body)", color: "#3BD0E3" }}>Saldo después de recargar</span>
            <span className="disp" style={{ fontSize: 50, lineHeight: 1.05, color: "#fff", letterSpacing: "-.02em" }}>
              {pesos(saldo + (valido ? valor * 100 : 0))}
            </span>
            <span style={{ font: "500 14px var(--f-body)", color: "#C9E6EE" }}>Hoy tienes {pesos(saldo)}</span>
          </div>
        </div>
      </div>
      <div className="entra-2" style={{ padding: "26px 20px 0", display: "flex", flexDirection: "column", gap: 14 }}>
        <span className="lbl">¿Cuánto quieres recargar?</span>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {[...OPCIONES, "otro" as const].map((v) => {
            const on = monto === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setMonto(v)}
                aria-pressed={on}
                style={{
                  height: 56, borderRadius: 18, border: `2px solid ${on ? "#0B6A88" : "#D5E3E9"}`, background: on ? "#0B6A88" : "#fff",
                  color: on ? "#fff" : "#0E2A3B", font: "800 18px var(--f-body)", cursor: "pointer", transition: "all .2s",
                }}
              >
                {v === "otro" ? "Otro monto" : pesos(v * 100)}
              </button>
            );
          })}
        </div>
        {monto === "otro" && (
          <label style={{ display: "flex", alignItems: "center", gap: 8, height: 58, padding: "0 18px", borderRadius: 18, background: "#fff", border: "2px solid #0B6A88", animation: "pop .25s ease-out both" }}>
            <span style={{ font: "800 22px var(--f-body)", color: "#52666F" }}>$</span>
            <input
              autoFocus
              value={otro ? Number(otro.replace(/\D/g, "") || 0).toLocaleString("es-CO") : ""}
              onChange={(e) => setOtro(e.target.value.replace(/\D/g, "").slice(0, 7))}
              inputMode="numeric"
              placeholder={`Mínimo ${MIN.toLocaleString("es-CO")}`}
              aria-label="Monto a recargar"
              style={{ flex: 1, border: "none", outline: "none", background: "transparent", font: "800 22px var(--f-body)", color: "#0E2A3B", minWidth: 0 }}
            />
          </label>
        )}
        {monto === "otro" && valor > 0 && !valido && (
          <span className="small" style={{ color: "var(--err)", fontWeight: 600 }}>
            El monto debe estar entre {pesos(MIN * 100)} y {pesos(MAX * 100)}.
          </span>
        )}
      </div>
      <div style={{ marginTop: "auto", padding: "24px 20px calc(30px + var(--safe-b))", display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="al info" style={{ display: "flex", gap: 12, fontWeight: 500, fontSize: 13 }}>
          <span style={{ width: 14, height: 16, borderRadius: 4, background: "#0B6A88", flex: "none", marginTop: 2 }} />
          Te llevaremos a la pasarela de pago (PSE, tarjeta o Nequi) para completar la recarga. Vuelves a la app automáticamente.
        </div>
        {error && <div className="al err">{error}</div>}
        <button type="button" className="btn" disabled={!valido || saliendo} onClick={continuar}>
          Continuar · {pesos((valido ? valor : 0) * 100)}
        </button>
      </div>
      {saliendo && (
        <div className="capa oscura">
          <div>
            <div className="barra">
              <i />
            </div>
            <span className="disp t24">Abriendo pasarela de pago</span>
            <span style={{ font: "500 14px var(--f-body)", color: "#C9E6EE" }}>Recarga de {pesos(valor * 100)}</span>
          </div>
        </div>
      )}
    </main>
  );
}
