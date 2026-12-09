"use client";

import { animDe, Maquina } from "@/components/Maquina";
import { hora } from "@/lib/format";
import type { MaquinaGrupo } from "@/lib/types";

const PILL: Record<string, string> = { libre: "verde", en_uso: "agua", sin_conexion: "gris", fuera_de_servicio: "rojo" };

/** "¿Lavar o secar?": las máquinas de una Pi (un solo QR), cada una con su
 *  animación y estado. Al tocar una se van a sus ciclos. */
export function ElegirMaquina({ grupo, elegir }: { grupo: MaquinaGrupo[]; elegir: (m: MaquinaGrupo) => void }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(grupo.length, 2)}, 1fr)`, gap: 12 }}>
      {grupo.map((m, i) => {
        const seca = m.tipo === "secadora";
        const usable = m.disponible || m.ciclo_propio;
        return (
          <button
            key={m.device_id}
            type="button"
            onClick={() => elegir(m)}
            aria-label={`${seca ? "Secadora" : "Lavadora"} ${m.nombre}: ${m.estado_texto}`}
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "18px 10px 16px",
              borderRadius: 24, border: `2px solid ${seca ? "#FFD3C2" : "#CFE6EE"}`, background: seca ? "#FFF1EA" : "#EAF5F8",
              color: "#0E2A3B", cursor: "pointer", opacity: usable ? 1 : 0.7, textAlign: "center", minWidth: 0,
              animation: `up .35s ${i * 0.07}s ease-out both`,
            }}
          >
            <Maquina tipo={m.tipo} estado={m.disponible ? "free" : animDe(m.estado)} ancho={84} />
            <span className="disp" style={{ fontSize: 20 }}>
              {seca ? "Secar" : "Lavar"}
            </span>
            <span style={{ font: "600 12px var(--f-body)", color: "#52666F", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {m.nombre}
            </span>
            <span className={`pill ${PILL[m.estado]}`}>
              {m.ciclo_propio ? "Tu ciclo" : m.estado === "en_uso" && m.fin_estimado_at ? `Libre ${hora(m.fin_estimado_at)}` : m.estado_texto}
            </span>
            {m.disponible && (
              <span style={{ font: "600 12px var(--f-body)", color: "#52666F" }}>
                {m.cantidad_ciclos === 1 ? "1 ciclo" : `${m.cantidad_ciclos} ciclos`}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
