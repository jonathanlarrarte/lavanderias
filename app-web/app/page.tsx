"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Cabecera } from "@/components/Cabecera";
import { animDe, Maquina } from "@/components/Maquina";
import { Nav } from "@/components/Nav";
import { api } from "@/lib/api";
import { restante, useAhora } from "@/lib/ahora";
import { hora, pesos, primerNombre } from "@/lib/format";
import { useSesion } from "@/lib/sesion";
import type { Ciclo, Maquina as M } from "@/lib/types";

const PILL: Record<string, string> = { libre: "verde", en_uso: "agua", sin_conexion: "gris", fuera_de_servicio: "rojo" };

function TarjetaCiclo({ c, ahora }: { c: Ciclo; ahora: number }) {
  const total = c.minutos * 60_000;
  const pasado = ahora - new Date(c.inicio_at).getTime();
  const pct = Math.min(100, Math.max(2, (pasado / total) * 100));
  const terminado = c.terminado || pct >= 100;
  const casi = !terminado && new Date(c.fin_estimado_at).getTime() - ahora < 5 * 60_000;
  const seca = c.tipo === "secadora";
  return (
    <Link
      href="/ciclo"
      className="entra"
      style={{
        display: "flex", alignItems: "center", gap: 16, padding: "16px 18px", borderRadius: 26, textDecoration: "none",
        background: terminado ? "#DCF5EA" : "#0E2A3B", color: terminado ? "#0E2A3B" : "#fff",
      }}
    >
      <div style={{ flex: "none", background: terminado ? "#fff" : seca ? "#FFF1EA" : "#EAF5F8", borderRadius: 20, padding: 8 }}>
        <Maquina tipo={c.tipo} estado={terminado ? "done" : casi ? "finishing" : "busy"} ancho={54} />
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ font: "700 13px var(--f-body)", color: terminado ? "#0B6240" : "#3BD0E3" }}>
          {terminado ? "¡Tu ropa está lista!" : seca ? "Secando" : "Lavando"} · {c.maquina_nombre}
        </span>
        <span className="disp" style={{ fontSize: 24 }}>
          {terminado ? "Ve a retirarla" : `Faltan ${restante(c.fin_estimado_at, ahora)}`}
        </span>
        {!terminado && (
          <>
            <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,.15)", overflow: "hidden", marginTop: 4 }}>
              <div style={{ width: `${pct}%`, height: "100%", borderRadius: 3, background: "linear-gradient(90deg,#1FB6C9,#3BD0E3)", transition: "width 1s linear" }} />
            </div>
            <span style={{ font: "500 12px var(--f-body)", color: "#C9E6EE" }}>
              {c.plan_nombre} · termina a las {hora(c.fin_estimado_at)}
            </span>
          </>
        )}
      </div>
      <span aria-hidden="true" style={{ fontSize: 22, opacity: 0.7 }}>
        ›
      </span>
    </Link>
  );
}

/** Agrupa por sede (en el orden que llegan). Si ninguna tiene sede, un solo
 *  grupo sin título; si algunas sí, las sin sede van en "Otras". */
function porSede(lista: M[]): [string | null, M[]][] {
  if (!lista.some((m) => m.sede)) return [[null, lista]];
  const grupos = new Map<string, M[]>();
  for (const m of lista) {
    const k = m.sede ?? "Otras";
    grupos.set(k, [...(grupos.get(k) ?? []), m]);
  }
  return [...grupos.entries()];
}

function Tile({ m, ahora, i, desdeApp }: { m: M; ahora: number; i: number; desdeApp: boolean }) {
  const casi = m.fin_estimado_at ? new Date(m.fin_estimado_at).getTime() - ahora < 5 * 60_000 : false;
  const seca = m.tipo === "secadora";
  return (
    <Link
      // Si el admin solo permite iniciar escaneando, la tarjeta lleva al escáner.
      href={m.ciclo_propio ? "/ciclo" : desdeApp ? `/m/${encodeURIComponent(m.codigo)}?o=app` : "/escanear"}
      style={{
        display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "16px 10px 14px", borderRadius: 24,
        background: m.estado === "sin_conexion" ? "#E8EEF1" : m.estado === "fuera_de_servicio" ? "#FDECEA" : seca ? "#FFF1EA" : "#EAF5F8",
        textDecoration: "none", color: "var(--navy)", animation: `pop .4s ${i * 0.05}s ease-out both`,
        outline: m.ciclo_propio ? "2px solid #0B6A88" : undefined,
      }}
    >
      <Maquina tipo={m.tipo} estado={animDe(m.estado, casi)} ancho={74} />
      <span style={{ font: "700 15px var(--f-body)", textAlign: "center", marginTop: 6 }}>{m.nombre}</span>
      <span className={`pill ${PILL[m.estado]}${m.estado === "en_uso" ? " vivo" : ""}`}>
        {m.estado === "en_uso" && m.fin_estimado_at ? (m.ciclo_propio ? "Tu ciclo · " : "Libre en ") + restante(m.fin_estimado_at, ahora) : m.estado_texto}
      </span>
      <span style={{ font: "600 11px var(--f-body)", color: "var(--muted)", letterSpacing: ".06em" }}>{m.codigo}</span>
    </Link>
  );
}

export default function Inicio() {
  const { me } = useSesion();
  const ahora = useAhora(1000);
  const ciclo = useQuery({ queryKey: ["ciclo"], queryFn: api.cicloActivo, enabled: !!me, refetchInterval: 15_000 });
  const maquinas = useQuery({ queryKey: ["maquinas"], queryFn: api.maquinas, enabled: !!me, refetchInterval: 15_000 });
  const lista = maquinas.data ?? [];
  const libres = lista.filter((m) => m.disponible).length;

  return (
    <main className="app con-nav">
      <Cabecera me={me} titulo={me ? `Hola, ${primerNombre(me.nombre)}` : " "} />
      <div className="cuerpo" style={{ gap: 18, paddingTop: 18 }}>
        {ciclo.data && <TarjetaCiclo c={ciclo.data} ahora={ahora} />}

        <Link href="/wallet" className="card entra-2" style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 18px", textDecoration: "none", color: "inherit" }}>
          <span style={{ flex: 1 }}>
            <span className="sub" style={{ display: "block" }}>
              Tu saldo
            </span>
            <span className="disp" style={{ fontSize: 26 }}>
              {me ? pesos(me.saldo_centavos) : "—"}
            </span>
          </span>
          <span className="btn" style={{ width: "auto", height: 44, padding: "0 18px", fontSize: 15 }}>
            + Recargar
          </span>
        </Link>

        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <h2 className="disp" style={{ fontSize: 22 }}>
            Máquinas
          </h2>
          {lista.length > 0 && (
            <span className="sub small">
              {libres} libre{libres === 1 ? "" : "s"} de {lista.length}
            </span>
          )}
        </div>
        {maquinas.isLoading && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="esqueleto" style={{ height: 196 }} />
            ))}
          </div>
        )}
        {!maquinas.isLoading && lista.length === 0 && (
          <div className="al info">Tu lavandería todavía no tiene máquinas registradas en SpinPay.</div>
        )}
        {!maquinas.isLoading && lista.length > 0 && me && !me.inicio_app && (
          <p className="sub small" style={{ margin: "0 0 10px" }}>
            Para usar una máquina, escanea su QR o escribe el código que tiene pegado.
          </p>
        )}
        {porSede(lista).map(([sede, maquinasSede], g) => (
          <section key={sede ?? "_sin"} aria-label={sede ?? "Máquinas"} style={{ marginTop: g === 0 ? 0 : 18 }}>
            {sede !== null && (
              <h3 style={{ display: "flex", alignItems: "center", gap: 8, font: "800 15px var(--f-body)", margin: "0 0 10px", color: "var(--navy)" }}>
                <span aria-hidden="true">📍</span> {sede}
                <span style={{ font: "600 12px var(--f-body)", color: "var(--muted)" }}>
                  · {maquinasSede.filter((m) => m.disponible).length} libre{maquinasSede.filter((m) => m.disponible).length === 1 ? "" : "s"}
                </span>
              </h3>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {maquinasSede.map((m, i) => (
                <Tile key={m.device_id} m={m} ahora={ahora} i={i} desdeApp={!!me?.inicio_app} />
              ))}
            </div>
          </section>
        ))}
      </div>
      <Nav />
    </main>
  );
}
