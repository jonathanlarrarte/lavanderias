"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Confeti } from "@/components/Confeti";
import { Maquina } from "@/components/Maquina";
import { api, ApiError } from "@/lib/api";
import { useAhora } from "@/lib/ahora";
import { hora, pesos } from "@/lib/format";
import { useSesion } from "@/lib/sesion";

function reloj(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export default function CicloPage() {
  const { me } = useSesion();
  const qc = useQueryClient();
  const ahora = useAhora(1000);
  const q = useQuery({ queryKey: ["ciclo"], queryFn: api.cicloActivo, enabled: !!me, refetchInterval: 20_000 });
  const [fase, setFase] = useState<"normal" | "abriendo" | "gracias">("normal");
  const [error, setError] = useState<string | null>(null);
  const c = q.data;

  if (q.isLoading || !me) {
    return (
      <main className="app">
        <div className="cuerpo" style={{ justifyContent: "center", alignItems: "center" }}>
          <Maquina tipo="lavadora" estado="busy" ancho={90} />
        </div>
      </main>
    );
  }

  if (!c && fase !== "gracias") {
    return (
      <main className="app">
        <div className="top">
          <Link href="/" className="atras" aria-label="Volver">
            ‹
          </Link>
        </div>
        <div className="cuerpo" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", gap: 14 }}>
          <Maquina tipo="lavadora" estado="free" ancho={110} />
          <h1 className="disp t30" style={{ marginTop: 14 }}>
            No tienes ciclos en curso
          </h1>
          <p className="sub">Escanea una máquina libre para empezar.</p>
          <Link href="/escanear" className="btn" style={{ marginTop: 10 }}>
            Escanear máquina
          </Link>
        </div>
      </main>
    );
  }

  if (fase === "gracias" || !c) {
    return (
      <main className="app" style={{ background: "#FFF6E0" }}>
        <Confeti n={30} />
        <div className="cuerpo" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", gap: 12, padding: "0 32px" }}>
          <div style={{ height: 250, display: "flex", alignItems: "center" }}>
            <Maquina tipo={c?.tipo ?? "lavadora"} estado="door" ancho={170} />
          </div>
          <span className="pill ambar" style={{ marginTop: 20 }}>
            Puerta abierta
          </span>
          <h1 className="disp t32">¡Gracias!</h1>
          <p className="sub" style={{ fontSize: 15, lineHeight: 1.5 }}>
            Cierra la puerta al terminar: la máquina queda libre para el siguiente vecino.
          </p>
        </div>
        <div style={{ padding: "0 20px calc(30px + var(--safe-b))" }}>
          <Link href="/" className="btn">
            Volver al inicio
          </Link>
        </div>
      </main>
    );
  }

  const fin = new Date(c.fin_estimado_at).getTime();
  const total = c.minutos * 60_000;
  const falta = fin - ahora;
  const terminado = c.terminado || falta <= 0;
  const pct = Math.min(100, Math.max(0, ((total - falta) / total) * 100));
  const seca = c.tipo === "secadora";

  async function abri() {
    if (!c) return;
    setError(null);
    setFase("abriendo");
    try {
      await api.retirar(c.session_id);
      await new Promise((r) => setTimeout(r, 900));
      qc.setQueryData(["ciclo"], null);
      qc.invalidateQueries({ queryKey: ["maquinas"] });
      setFase("gracias");
    } catch (err) {
      setFase("normal");
      setError(err instanceof ApiError ? err.message : "No pudimos registrarlo. Intenta de nuevo.");
    }
  }

  if (terminado) {
    return (
      <main className="app" style={{ background: fase === "abriendo" ? "#FFF6E0" : "#F2F8FA", transition: "background .6s" }}>
        <div style={{ padding: "16px 14px 0" }}>
          <div
            style={{
              display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 22, background: "#0E2A3B", color: "#fff",
              boxShadow: "0 14px 30px -14px rgba(14,42,59,.6)", animation: "drop .7s cubic-bezier(.2,.9,.3,1.2) both",
            }}
          >
            <div style={{ width: 42, height: 42, borderRadius: 12, background: "#163B50", display: "grid", placeItems: "center", flex: "none" }}>
              <Maquina tipo={c.tipo} estado="icon" ancho={22} quieta />
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ font: "700 14px var(--f-body)" }}>Tu ropa está lista</span>
              <span style={{ font: "500 13px var(--f-body)", color: "#C9E6EE" }}>{c.maquina_nombre} terminó el ciclo</span>
            </div>
            <span style={{ font: "500 12px var(--f-body)", color: "#8FB3C2", alignSelf: "flex-start" }}>{hora(c.fin_estimado_at)}</span>
          </div>
        </div>
        <div className="cuerpo" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", gap: 12, padding: "0 32px" }}>
          <div style={{ height: 250, display: "flex", alignItems: "center" }}>
            <Maquina tipo={c.tipo} estado={fase === "abriendo" ? "door" : "done"} ancho={170} />
          </div>
          <span className={`pill ${fase === "abriendo" ? "ambar" : "verde"}`} style={{ marginTop: 20 }}>
            {fase === "abriendo" ? "Puerta abierta" : "Lista"}
          </span>
          <h1 className="disp t32">{seca ? "Tu ropa ya está seca" : "Tu ropa está lista"}</h1>
          <p className="sub" style={{ fontSize: 15, lineHeight: 1.5 }}>
            Abre la puerta y retírala. La máquina se libera para el siguiente vecino al cerrarla.
          </p>
          {error && <div className="al err">{error}</div>}
        </div>
        <div style={{ padding: "0 20px calc(30px + var(--safe-b))", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, font: "600 13px var(--f-body)", color: "#52666F" }}>
            <span>{c.plan_nombre}</span>·<span>{c.minutos} min</span>·<span>{pesos(c.precio_centavos)}</span>
          </div>
          <button type="button" className="btn" disabled={fase === "abriendo"} onClick={abri}>
            {fase === "abriendo" ? "Abriendo..." : "Ya abrí la puerta"}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      <div className="top">
        <Link href="/" className="atras" aria-label="Volver">
          ‹
        </Link>
        <h1 className="disp t24">{seca ? "Secando" : "Lavando"}</h1>
      </div>
      <div className="cuerpo" style={{ alignItems: "center", textAlign: "center", gap: 10, paddingTop: 20 }}>
        <div
          className="entra"
          style={{ width: 250, height: 250, borderRadius: "50%", background: seca ? "#FFF1EA" : "#EAF5F8", display: "grid", placeItems: "center", position: "relative" }}
        >
          <svg width="250" height="250" viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }} aria-hidden="true">
            <circle cx="50" cy="50" r="47" fill="none" stroke="#D5E3E9" strokeWidth="3" />
            <circle
              cx="50" cy="50" r="47" fill="none" stroke={seca ? "#FF7A59" : "#1FB6C9"} strokeWidth="3.4" strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * 295.3} 295.3`} style={{ transition: "stroke-dasharray 1s linear" }}
            />
          </svg>
          <Maquina tipo={c.tipo} estado={falta < 5 * 60_000 ? "finishing" : "busy"} ancho={130} />
        </div>
        <span className={`pill ${seca ? "coral" : "agua"} vivo`} style={{ marginTop: 18 }}>
          {c.maquina_nombre}
          {c.maquina_codigo ? ` · ${c.maquina_codigo}` : ""}
        </span>
        <span className="disp" style={{ fontSize: 56, letterSpacing: "-.02em", fontVariantNumeric: "tabular-nums" }}>
          {reloj(falta)}
        </span>
        <span className="sub">Termina a las {hora(c.fin_estimado_at)}</span>
        <div className="card" style={{ width: "100%", marginTop: 14, padding: "4px 18px", textAlign: "left" }}>
          {[
            ["Ciclo", [c.plan_nombre, c.plan_descripcion].filter(Boolean).join(" · ")],
            ["Duración", `${c.minutos} min`],
            ["Pagado", pesos(c.precio_centavos)],
          ].map(([k, v], i) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderTop: i ? "1px dashed #D5E3E9" : undefined, font: "600 14px var(--f-body)" }}>
              <span className="muted">{k}</span>
              <span style={{ fontWeight: 800 }}>{v}</span>
            </div>
          ))}
        </div>
        <p className="sub small" style={{ marginTop: 6 }}>
          {me.avisar_fin_ciclo ? "Te avisamos por correo cuando termine. Puedes cerrar la app." : "Activa el aviso de fin de ciclo en tu perfil para recibir un correo."}
        </p>
      </div>
      <div style={{ padding: "8px 20px calc(30px + var(--safe-b))" }}>
        <Link href="/" className="btn claro">
          Volver a las máquinas
        </Link>
      </div>
    </main>
  );
}
