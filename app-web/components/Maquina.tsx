import type { CSSProperties } from "react";
import { useId } from "react";

/** Lavadora/secadora animada de designs/wallet-v2 (función `machine`). */
export type EstadoAnim = "free" | "busy" | "finishing" | "done" | "door" | "offline" | "fault" | "icon";

const BASE = { body: "#fff", panel: "#D4ECF2", ring: "#BFE3EB", glass: "#EAF7FA", c1: "#1FB6C9", c2: "#0F6E8C", c3: "#8FDDE8", led: "#22B07D", line: "#0E2A3B", dial: "#0E2A3B" };
const DRY = { panel: "#FFE0D4", ring: "#FFD3C2", glass: "#FFF3EC", c1: "#FF7A59", c2: "#F2B134", c3: "#FFB59E" };
const OFF = { body: "#EEF2F4", panel: "#DEE5E9", ring: "#CCD6DC", glass: "#E4EAEE", c1: "#B7C3CA", c2: "#9EACB5", c3: "#CAD4DA", led: "#9EACB5", line: "#6C7B85", dial: "#6C7B85" };

export function Maquina({
  tipo,
  estado,
  ancho = 92,
  quieta = false,
}: {
  tipo: "lavadora" | "secadora";
  estado: EstadoAnim;
  ancho?: number;
  quieta?: boolean;
}) {
  const clipId = "clip" + useId().replace(/:/g, "");
  const dry = tipo === "secadora";
  const p = { ...BASE, ...(dry ? DRY : {}), ...(estado === "offline" ? OFF : {}) };
  const A = (n: string, d: number, t = "linear", del = 0, o = "center"): CSSProperties =>
    quieta ? {} : { animation: `${n} ${d}s ${t} ${del}s infinite`, transformBox: "fill-box", transformOrigin: o };

  const busy = estado === "busy";
  const fin = estado === "finishing";
  const done = estado === "done";
  const door = estado === "door";
  const fault = estado === "fault";
  const off = estado === "offline";

  const mainA = busy || fin || fault ? A("shake", 0.18) : ["free", "done", "door"].includes(estado) ? A("float", 3, "ease-in-out") : {};
  let led = p.led;
  let ledA: CSSProperties = {};
  if (busy) ledA = A("pulse", 1.6, "ease-in-out");
  if (fin) {
    led = "#FF7A59";
    ledA = A("blink", 1.4);
  }
  if (fault) {
    led = "#D92D20";
    ledA = A("blink", 1.4);
  }
  if (door) {
    led = "#F2B134";
    ledA = A("blink", 1.4);
  }
  const spinA = busy ? A("spin", 2.4) : fin ? A("spin", 1.1) : {};

  const check = <path d="M-4.5 0l3 3 6-6" stroke="#fff" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  const wifi = (
    <>
      <path d="M-5.5 -1.5a8 8 0 0 1 11 0" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M-3 1.5a4 4 0 0 1 6 0" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" />
      <circle cy={4.5} r={1.3} fill="#fff" />
    </>
  );
  const badge = (fill: string, kids: React.ReactNode, anim?: CSSProperties) => (
    <g transform="translate(87 2)">
      <g style={anim ?? {}}>
        <circle r={11} fill={fill} stroke="#fff" strokeWidth={2.5} />
        {kids}
      </g>
    </g>
  );

  return (
    <svg viewBox="0 -8 100 128" width={ancho} height={ancho * 1.28} aria-hidden="true" style={{ overflow: "visible", display: "block" }}>
      <g style={mainA}>
        <rect x={6} y={4} width={88} height={112} rx={14} fill={p.body} stroke={p.line} strokeWidth={2.5} strokeDasharray={off ? "5 4" : undefined} />
        <path d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" fill={p.panel} stroke={p.line} strokeWidth={2.5} strokeLinejoin="round" />
        <circle cx={23} cy={17} r={6} fill="#fff" stroke={p.dial} strokeWidth={2} />
        <path d="M23 13v4" stroke={p.dial} strokeWidth={2} strokeLinecap="round" />
        {dry ? (
          <path d="M36 17q3.5-5 7 0t7 0t7 0" fill="none" stroke={p.c1} strokeWidth={2.2} strokeLinecap="round" />
        ) : (
          <rect x={36} y={13} width={26} height={8} rx={4} fill="#fff" stroke={p.line} strokeWidth={2} />
        )}
        <circle cx={78} cy={17} r={3.5} fill={led} style={ledA} />
        <circle cx={50} cy={75} r={32} fill={p.ring} stroke={p.line} strokeWidth={2.5} />
        {door ? (
          <>
            <circle cx={50} cy={75} r={25} fill="#1B3A4B" stroke={p.line} strokeWidth={2} />
            <g opacity={0.9}>
              <circle cx={44} cy={82} r={7} fill={p.c1} />
              <circle cx={56} cy={84} r={6} fill={p.c2} />
            </g>
            <g style={A("door", 3, "ease-in-out", 0, "right center")}>
              <ellipse cx={8} cy={75} rx={10} ry={32} fill={p.ring} stroke={p.line} strokeWidth={2.5} />
              <ellipse cx={8} cy={75} rx={6} ry={24} fill={p.glass} stroke={p.line} strokeWidth={2} />
            </g>
          </>
        ) : (
          <>
            <defs>
              <clipPath id={clipId}>
                <circle cx={50} cy={75} r={25} />
              </clipPath>
            </defs>
            <circle cx={50} cy={75} r={25} fill={p.glass} />
            <g clipPath={`url(#${clipId})`}>
              {busy && !dry && (
                <path
                  d="M0 80q6.25-4 12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0t12.5 0V104H0z"
                  fill={p.c1}
                  opacity={0.35}
                  style={quieta ? {} : { animation: "slosh 1.2s linear infinite" }}
                />
              )}
              {(busy || fin) && dry && <circle cx={50} cy={75} r={25} fill="#FF7A59" style={A("glow", 2, "ease-in-out")} />}
              {done && <circle cx={50} cy={75} r={25} fill="#22B07D" style={A("glow", 2.4, "ease-in-out")} />}
              <g style={spinA}>
                <circle cx={50} cy={75} r={22} fill="transparent" />
                <circle cx={42} cy={70} r={7} fill={p.c1} />
                <circle cx={58} cy={72} r={8} fill={p.c2} />
                <circle cx={50} cy={86} r={5} fill={p.c3} />
              </g>
            </g>
            <circle cx={50} cy={75} r={25} fill="none" stroke={p.line} strokeWidth={2} />
            <path d="M34 66a18 18 0 0 1 10-11" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" />
          </>
        )}
      </g>
      {busy &&
        !dry &&
        [
          [40, 70, 2.6, 0],
          [58, 76, 2, 0.8],
          [50, 84, 1.8, 1.5],
        ].map(([x, y, r, d], i) => <circle key={"b" + i} cx={x} cy={y} r={r} fill="#fff" stroke={p.c1} strokeWidth={1.2} style={A("rise", 2.4, "ease-out", d)} />)}
      {(busy || fin) &&
        dry &&
        (fin
          ? [
              [36, 0, 4, 0],
              [52, -3, 5, 0.85],
              [66, 0, 4, 1.7],
            ]
          : [
              [42, 0, 4.5, 0],
              [60, -2, 4, 1.3],
            ]
        ).map(([x, y, r, d], i) => <circle key={"s" + i} cx={x} cy={y} r={r} fill={p.c3} style={A("steam", 2.6, "ease-out", d)} />)}
      {fin &&
        !dry &&
        [
          [38, -1, 3.5, 0],
          [60, -2, 4, 1.2],
        ].map(([x, y, r, d], i) => <circle key={"w" + i} cx={x} cy={y} r={r} fill={p.c3} style={A("steam", 2.6, "ease-out", d)} />)}
      {done &&
        [
          [14, 40, 0],
          [90, 52, 0.7],
          [82, 112, 1.4],
        ].map(([x, y, d], i) => (
          <g key={"t" + i} transform={`translate(${x} ${y})`}>
            <path d="M0 -5L1.4 -1.4 5 0 1.4 1.4 0 5 -1.4 1.4 -5 0 -1.4 -1.4z" fill="#22B07D" style={A("twinkle", 2.1, "ease-in-out", d)} />
          </g>
        ))}
      {["free", "busy", "finishing"].includes(estado) && badge("#22B07D", wifi)}
      {off &&
        badge(
          "#6C7B85",
          <>
            {wifi}
            <path d="M-6 -6L6 6" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
          </>,
          A("blink", 1.4),
        )}
      {done && badge("#22B07D", check)}
      {fault &&
        badge(
          "#D92D20",
          <text y={4.5} textAnchor="middle" fill="#fff" style={{ font: "800 14px var(--f-body)" }}>
            !
          </text>,
          A("blink", 1.4),
        )}
      {door &&
        badge(
          "#F2B134",
          <>
            <rect x={-3.5} y={-5} width={7} height={10} rx={1.5} fill="none" stroke="#fff" strokeWidth={1.8} />
            <circle cx={1.5} cy={0} r={1} fill="#fff" />
          </>,
        )}
    </svg>
  );
}

/** Estado de la API → animación. */
export function animDe(estado: string, terminando = false): EstadoAnim {
  if (estado === "en_uso") return terminando ? "finishing" : "busy";
  if (estado === "sin_conexion") return "offline";
  if (estado === "fuera_de_servicio") return "fault";
  return "free";
}
