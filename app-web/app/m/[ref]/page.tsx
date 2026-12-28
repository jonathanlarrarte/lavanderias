"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Confeti } from "@/components/Confeti";
import { ElegirMaquina } from "@/components/ElegirMaquina";
import { animDe, Maquina } from "@/components/Maquina";
import { api, ApiError } from "@/lib/api";
import { restante, useAhora } from "@/lib/ahora";
import { hora, pesos } from "@/lib/format";
import { useSesion } from "@/lib/sesion";
import type { Ciclo, MaquinaGrupo, Plan } from "@/lib/types";

type Fase = { t: "elegir" } | { t: "confirmar" } | { t: "pagando" } | { t: "ok"; ciclo: Ciclo } | { t: "error"; titulo: string; texto: string; cta: string; ir: string | null; anim: "busy" | "free" | "offline" };

const PILL: Record<string, string> = { libre: "verde", en_uso: "agua", sin_conexion: "gris", fuera_de_servicio: "rojo" };

export default function ElegirCiclo({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ e?: string; o?: string }>;
}) {
  const { ref } = use(params);
  // ?e=1: ya se eligió lavadora/secadora en el selector (un solo QR por Pi).
  const sp = use(searchParams);
  const [elegida, setElegida] = useState(sp.e === "1");
  // ?o=app: llegó tocando la máquina en la lista; si no, escaneó el QR o
  // escribió el código. El admin decide cuáles valen (el servidor también).
  const origen: "qr" | "app" = sp.o === "app" ? "app" : "qr";
  const router = useRouter();
  const qc = useQueryClient();
  const { me } = useSesion();
  const ahora = useAhora(1000);
  const q = useQuery({ queryKey: ["maquina", ref], queryFn: () => api.maquina(decodeURIComponent(ref)), enabled: !!me, refetchInterval: 15_000 });
  const m = q.data;
  const [sel, setSel] = useState<string | null>(null);
  const [fase, setFase] = useState<Fase>({ t: "elegir" });

  // Preselecciona el ciclo más barato que alcance.
  useEffect(() => {
    if (m && !sel) setSel(m.planes.find((p) => p.alcanza)?.id ?? null);
  }, [m, sel]);

  if (q.isError) {
    return (
      <main className="app">
        <div className="top">
          <Link href="/" className="atras" aria-label="Volver">
            ‹
          </Link>
        </div>
        <div className="cuerpo" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", gap: 14 }}>
          <Maquina tipo="lavadora" estado="offline" ancho={100} />
          <h1 className="disp t24">No encontramos esta máquina</h1>
          <p className="sub">Revisa el código o escanéala de nuevo.</p>
          <Link href="/escanear" className="btn">
            Escanear
          </Link>
        </div>
      </main>
    );
  }

  const grupo = m?.grupo ?? [];
  function elegir(g: MaquinaGrupo) {
    if (g.ciclo_propio && !g.disponible) return router.push("/ciclo");
    if (m && g.device_id === m.device_id) return setElegida(true);
    router.push(`/m/${encodeURIComponent(g.codigo)}?e=1${origen === "app" ? "&o=app" : ""}`);
  }
  const permitido = !me || (origen === "qr" ? me.inicio_qr : me.inicio_app);

  if (m && grupo.length > 1 && !elegida) {
    return (
      <main className="app">
        <div className="top">
          <Link href="/" className="atras" aria-label="Volver">
            ‹
          </Link>
          <h1 className="disp" style={{ fontSize: 22 }}>
            ¿Lavar o secar?
          </h1>
        </div>
        <div className="cuerpo" style={{ gap: 18 }}>
          {m.sede && (
            <div className="al info" style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span aria-hidden="true">📍</span> Estás en <b>{m.sede}</b>
            </div>
          )}
          <p className="sub">Elige la máquina y luego el ciclo. Tu saldo: <b>{pesos(m.saldo_centavos)}</b></p>
          <ElegirMaquina grupo={grupo} elegir={elegir} />
        </div>
      </main>
    );
  }

  const plan: Plan | undefined = m?.planes.find((p) => p.id === sel);
  const saldo = m?.saldo_centavos ?? me?.saldo_centavos ?? 0;
  const despues = plan ? saldo - plan.precio_centavos : saldo;
  const seca = m?.tipo === "secadora";
  const casi = m?.fin_estimado_at ? new Date(m.fin_estimado_at).getTime() - ahora < 5 * 60_000 : false;

  async function pagar() {
    if (!m || !plan) return;
    setFase({ t: "pagando" });
    const inicio = Date.now();
    try {
      const ciclo = await api.iniciar(m.device_id, plan.id, origen);
      // Que la animación de "procesando" se alcance a ver.
      await new Promise((r) => setTimeout(r, Math.max(0, 1400 - (Date.now() - inicio))));
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["wallet"] });
      qc.invalidateQueries({ queryKey: ["maquinas"] });
      qc.setQueryData(["ciclo"], ciclo);
      setFase({ t: "ok", ciclo });
    } catch (err) {
      const e = err instanceof ApiError ? err : null;
      if (e?.codigo === "origen_no_permitido") {
        setFase({ t: "error", titulo: "Escanea la máquina", texto: e.message, cta: origen === "app" ? "Escanear QR" : "Ver máquinas", ir: origen === "app" ? "/escanear" : "/", anim: "free" });
      } else if (e?.codigo === "saldo_insuficiente") {
        setFase({ t: "error", titulo: "Tu saldo cambió", texto: `Ya no te alcanza para ${plan.nombre}. Recarga o elige un ciclo más corto.`, cta: "Recargar saldo", ir: "/wallet/recargar", anim: "free" });
      } else if (e?.codigo === "no_disponible" || e?.status === 409) {
        setFase({ t: "error", titulo: "Alguien se adelantó", texto: e?.message && e.message !== "Error 409" ? e.message : "Otra persona inició esta máquina justo antes que tú. Elige otra máquina libre.", cta: "Ver máquinas libres", ir: "/", anim: "busy" });
      } else {
        setFase({ t: "error", titulo: "No pudimos encenderla", texto: e?.message ?? "Revisa tu conexión e intenta de nuevo.", cta: "Intentar de nuevo", ir: null, anim: "offline" });
      }
      qc.invalidateQueries({ queryKey: ["maquina", ref] });
    }
  }

  return (
    <main className="app">
      <div className="top">
        <Link
          href={grupo.length > 1 ? `/m/${encodeURIComponent(grupo[0].codigo)}${origen === "app" ? "?o=app" : ""}` : "/"}
          onClick={(e) => {
            if (grupo.length > 1 && m && grupo[0].device_id === m.device_id) {
              e.preventDefault();
              setElegida(false);
            }
          }}
          className="atras"
          aria-label="Volver"
        >
          ‹
        </Link>
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <h1 className="disp" style={{ fontSize: 20 }}>
            {m?.nombre ?? " "}
          </h1>
          {m && (
            <span style={{ font: "600 12px var(--f-body)", color: m.conectada ? "#0B6240" : "#6C7B85", display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: m.conectada ? "#22B07D" : "#9EACB5" }} />
              {m.conectada ? "Conectada" : "Sin conexión"} · {m.codigo}
              {m.sede ? ` · ${m.sede}` : ""}
            </span>
          )}
        </div>
      </div>

      <div style={{ padding: "16px 20px 0" }}>
        {m ? (
          <div className="blanda entra" style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 18px", background: seca ? "#FFF1EA" : undefined }}>
            <div style={{ flex: "none" }}>
              <Maquina tipo={m.tipo} estado={animDe(m.estado, casi)} ancho={64} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
              <span className="sub small">Tu saldo</span>
              <span className="disp" style={{ fontSize: 30, lineHeight: 1 }}>
                {pesos(saldo)}
              </span>
              <Link href="/wallet/recargar" style={{ font: "700 13px var(--f-body)" }}>
                Recargar
              </Link>
            </div>
            <span className={`pill ${PILL[m.estado]}`} style={{ alignSelf: "flex-start" }}>
              {m.estado_texto}
            </span>
          </div>
        ) : (
          <div className="esqueleto" style={{ height: 118 }} />
        )}
      </div>

      {m && !m.disponible && (
        <div style={{ padding: "16px 20px 0" }}>
          {m.ciclo_propio ? (
            <Link href="/ciclo" className="al info" style={{ display: "block", textDecoration: "none" }}>
              Esta máquina está con <b>tu ciclo</b>
              {m.fin_estimado_at ? ` · faltan ${restante(m.fin_estimado_at, ahora)}` : ""}. Ver ciclo →
            </Link>
          ) : (
            <div className={`al ${m.estado === "en_uso" ? "warn" : "err"}`}>
              {m.estado === "en_uso"
                ? `Está en uso${m.fin_estimado_at ? `: queda libre a las ${hora(m.fin_estimado_at)} (en ${restante(m.fin_estimado_at, ahora)})` : ""}.`
                : m.estado === "sin_conexion"
                  ? "La máquina no está conectada en este momento. Avisa a la administración si sigue así."
                  : "Está fuera de servicio por ahora."}
            </div>
          )}
        </div>
      )}

      <span className="lbl" style={{ padding: "20px 20px 10px" }}>
        Elige un ciclo
      </span>
      <div style={{ flex: 1, padding: "0 20px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
        {m?.planes.length === 0 && <div className="al info">Esta máquina todavía no tiene ciclos configurados.</div>}
        {m?.planes.map((p, i) => {
          const on = p.id === sel;
          const ok = p.alcanza;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => ok && setSel(p.id)}
              aria-pressed={on}
              disabled={!ok}
              style={{
                display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", borderRadius: 20, border: `2px solid ${on ? "#0B6A88" : "#D5E3E9"}`,
                background: on ? "#EAF5F8" : "#fff", opacity: ok ? 1 : 0.55, cursor: ok ? "pointer" : "not-allowed", textAlign: "left",
                transition: "all .2s", color: "#0E2A3B", animation: `up .35s ${i * 0.05}s ease-out both`,
              }}
            >
              <span style={{ width: 22, height: 22, borderRadius: "50%", border: `2px solid ${on ? "#0B6A88" : "#B9CDD5"}`, display: "grid", placeItems: "center", flex: "none" }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: on ? "#0B6A88" : "transparent", transition: "background .2s" }} />
              </span>
              <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ font: "700 16px var(--f-body)" }}>{p.nombre}</span>
                <span style={{ font: "600 12px var(--f-body)", color: ok ? "#52666F" : "#B42318" }}>
                  {ok ? [`${p.minutos} min`, p.descripcion].filter(Boolean).join(" · ") : `Saldo insuficiente · faltan ${pesos(p.precio_centavos - saldo)}`}
                </span>
              </span>
              <span style={{ font: "800 17px var(--f-body)" }}>{pesos(p.precio_centavos)}</span>
            </button>
          );
        })}
      </div>

      <div style={{ position: "sticky", bottom: 0, background: "#fff", borderTop: "1px solid #D5E3E9", padding: "14px 20px calc(28px + var(--safe-b))", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", font: "600 14px var(--f-body)", color: "#52666F" }}>
          <span>Saldo después del pago</span>
          <span style={{ color: "#0E2A3B", fontWeight: 800 }}>{plan ? pesos(despues) : "—"}</span>
        </div>
        {m && !permitido ? (
          <>
            <div className="al info">
              {origen === "app"
                ? "En esta lavandería los ciclos se inician escaneando el QR de la máquina (o escribiendo su código)."
                : "En esta lavandería los ciclos se inician desde la lista de máquinas de la app."}
            </div>
            <Link href={origen === "app" ? "/escanear" : "/"} className="btn">
              {origen === "app" ? "Escanear QR" : "Ver máquinas"}
            </Link>
          </>
        ) : m && m.planes.length > 0 && !m.planes.some((p) => p.alcanza) ? (
          <Link href="/wallet/recargar" className="btn">
            Recargar para lavar
          </Link>
        ) : (
          <button type="button" className="btn" disabled={!m?.disponible || !plan} onClick={() => setFase({ t: "confirmar" })}>
            {plan ? `Pagar ${pesos(plan.precio_centavos)} e iniciar` : "Elige un ciclo"}
          </button>
        )}
      </div>

      {fase.t === "confirmar" && m && plan && (
        <div className="capa clara" role="dialog" aria-label="Confirmar pago">
          <div>
            <Maquina tipo={m.tipo} estado="door" ancho={110} />
            <span className="disp" style={{ fontSize: 26, marginTop: 10 }}>
              ¿Ya metiste la ropa?
            </span>
            <span className="sub" style={{ fontSize: 15, lineHeight: 1.5 }}>
              Cierra bien la puerta de <b>{m.nombre}</b>. Al confirmar se descuentan <b>{pesos(plan.precio_centavos)}</b> de tu
              wallet y la {seca ? "secadora" : "lavadora"} arranca de inmediato ({plan.nombre}, {plan.minutos} min).
            </span>
            <button type="button" className="btn" style={{ marginTop: 10 }} onClick={pagar}>
              Sí, iniciar {seca ? "secado" : "lavado"}
            </button>
            <button type="button" className="link" onClick={() => setFase({ t: "elegir" })}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {fase.t === "pagando" && m && (
        <div className="capa clara">
          <div>
            <Maquina tipo={m.tipo} estado="busy" ancho={120} />
            <span className="disp" style={{ fontSize: 28, marginTop: 12 }}>
              Procesando pago…
            </span>
            <span className="sub">Descontando {plan ? pesos(plan.precio_centavos) : ""} de tu wallet y encendiendo la máquina</span>
            <div className="barra">
              <i />
            </div>
          </div>
        </div>
      )}
      {fase.t === "ok" && m && (
        <div className="capa clara">
          <Confeti n={28} />
          <div>
            <Maquina tipo={m.tipo} estado="busy" ancho={130} />
            <span className="disp" style={{ fontSize: 32, marginTop: 18, animation: "pop .5s both" }}>
              {seca ? "¡Ya está secando!" : "¡Ya está lavando!"}
            </span>
            <span className="sub" style={{ fontSize: 15 }}>
              {fase.ciclo.plan_nombre} · termina a las {hora(fase.ciclo.fin_estimado_at)}
            </span>
            <div className="card" style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 16px", font: "600 14px var(--f-body)" }}>
              Nuevo saldo <b>{pesos(fase.ciclo.saldo_centavos)}</b>
            </div>
            <span className="sub small">{me?.avisar_fin_ciclo ? "Te avisamos por correo cuando termine." : ""}</span>
            <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => router.push("/ciclo")}>
              Ver ciclo en curso
            </button>
          </div>
        </div>
      )}
      {fase.t === "error" && m && (
        <div className="capa clara">
          <div>
            <Maquina tipo={m.tipo} estado={fase.anim} ancho={110} />
            <span className="disp" style={{ fontSize: 30, marginTop: 18 }}>
              {fase.titulo}
            </span>
            <span className="sub" style={{ fontSize: 15, lineHeight: 1.5 }}>
              {fase.texto}
            </span>
            <span className="pill verde">No se descontó nada de tu saldo</span>
            <button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => (fase.ir ? router.push(fase.ir) : setFase({ t: "elegir" }))}>
              {fase.cta}
            </button>
            {fase.ir && (
              <button type="button" className="link" onClick={() => setFase({ t: "elegir" })}>
                Volver
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
