"use client";

// Ilustración de lavadora/secadora según la spec de diseño en
// plataforma-qr/LEEME.md (sección 4 "Máquinas animadas") — usada en las
// tarjetas de dispositivo de /mi-empresa, /lab y en el selector de tipo de
// LinkDeviceDrawer cuando el rubro de la empresa es lavandería.

export type MachineKind = "lavadora" | "secadora";
export type MachineState = "off" | "idle" | "running" | "suspended";

const BASE: Record<MachineKind, { panel: string; ring: string; glass: string; c1: string; c2: string; c3: string }> = {
  lavadora: { panel: "#D4ECF2", ring: "#BFE3EB", glass: "#EAF7FA", c1: "#1FB6C9", c2: "#0F6E8C", c3: "#8FDDE8" },
  secadora: { panel: "#FFE0D4", ring: "#FFD3C2", glass: "#FFF3EC", c1: "#FF7A59", c2: "#F2B134", c3: "#FFB59E" },
};

const OFF = {
  body: "#EEF2F4",
  panel: "#DEE5E9",
  ring: "#CCD6DC",
  glass: "#E4EAEE",
  c1: "#B7C3CA",
  c2: "#9EACB5",
  c3: "#CAD4DA",
  led: "#9EACB5",
  line: "#6C7B85",
};

const SUSPENDED_LED = "#F2B134";

function tokensFor(kind: MachineKind, state: MachineState) {
  const common = { body: "#FFFFFF", led: "#22B07D", line: "#0E2A3B" };
  if (state === "off") {
    return { ...common, ...BASE[kind], ...OFF };
  }
  const tokens = { ...common, ...BASE[kind] };
  if (state === "suspended") tokens.led = SUSPENDED_LED;
  return tokens;
}

export function LaundryMachineIcon({
  kind,
  state,
  size = 72,
}: {
  kind: MachineKind;
  state: MachineState;
  size?: number;
}) {
  const t = tokensFor(kind, state);
  const off = state === "off";
  const running = state === "running";
  const idleLike = state === "idle" || state === "suspended";

  const bodyAnim = running ? "mc-shake 0.18s linear infinite" : idleLike ? "mc-float 3s ease-in-out infinite" : "none";
  const drumAnim = running ? "drum-spin 2.4s linear infinite" : "none";
  const ledAnim = running ? "mc-pulse 1.6s ease-in-out infinite" : off ? "mc-blink 1.4s ease-in-out infinite" : "none";
  const badgeAnim = off ? "mc-blink 1.4s ease-in-out infinite" : "none";

  const badgeFill = off ? "#E6ECEF" : state === "suspended" ? "#FFF1CC" : "#DCF5EA";

  return (
    <svg viewBox="0 -8 100 128" width={size} height={Math.round((size * 128) / 100)} role="img" aria-hidden="true">
      <g style={{ animation: bodyAnim, transformBox: "fill-box", transformOrigin: "center" }}>
        <rect
          x="6"
          y="4"
          width="88"
          height="112"
          rx="14"
          fill={t.body}
          stroke={t.line}
          strokeWidth="2.5"
          strokeDasharray={off ? "5 4" : undefined}
        />
        <path d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" fill={t.panel} />
        <circle cx="23" cy="17" r="6" fill="none" stroke={t.line} strokeWidth="2" />

        {kind === "lavadora" ? (
          <rect x="36" y="13" width="26" height="8" rx="4" fill={t.ring} />
        ) : (
          <path d="M36 17q3.5-5 7 0t7 0t7 0" stroke={t.c2} strokeWidth="2" fill="none" strokeLinecap="round" />
        )}

        <circle
          cx="78"
          cy="17"
          r="3.5"
          fill={t.led}
          style={{ animation: ledAnim, transformBox: "fill-box", transformOrigin: "center" }}
        />

        <circle cx="50" cy="75" r="32" fill="none" stroke={t.ring} strokeWidth="2.5" />
        <circle cx="50" cy="75" r="25" fill={t.glass} stroke={t.ring} strokeWidth="2" />

        <g style={{ animation: drumAnim, transformBox: "fill-box", transformOrigin: "50px 75px" }}>
          <circle cx="42" cy="68" r="7" fill={t.c1} />
          <circle cx="59" cy="64" r="8" fill={t.c2} />
          <circle cx="56" cy="83" r="5" fill={t.c3} />
        </g>

        <path d="M34 66a18 18 0 0 1 10-11" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>

      {running &&
        (kind === "lavadora" ? (
          <g>
            <circle cx="40" cy="78" r="2.2" fill={t.c1} opacity="0.8" style={{ animation: "mc-rise 2.4s ease-in-out infinite" }} />
            <circle
              cx="58"
              cy="82"
              r="1.8"
              fill={t.c1}
              opacity="0.7"
              style={{ animation: "mc-rise 2.4s ease-in-out infinite", animationDelay: "0.8s" }}
            />
            <circle
              cx="50"
              cy="90"
              r="1.6"
              fill={t.c1}
              opacity="0.6"
              style={{ animation: "mc-rise 2.4s ease-in-out infinite", animationDelay: "1.5s" }}
            />
          </g>
        ) : (
          <g>
            <circle cx="42" cy="78" r="2.5" fill={t.c2} opacity="0.6" style={{ animation: "mc-steam 2.6s ease-out infinite" }} />
            <circle
              cx="58"
              cy="80"
              r="2"
              fill={t.c2}
              opacity="0.5"
              style={{ animation: "mc-steam 2.6s ease-out infinite", animationDelay: "0.9s" }}
            />
          </g>
        ))}

      <g transform="translate(87 2)">
        <circle r="11" fill={badgeFill} style={{ animation: badgeAnim }} />
        {off ? (
          <path d="M-5 -2a8 8 0 0 1 10 0M-5 2 5 -4" stroke="#6C7B85" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        ) : state === "suspended" ? (
          <text x="0" y="3.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#8A6116">
            !
          </text>
        ) : (
          <path d="M-5 -1a8 8 0 0 1 10 0M-2.5 2.5a4 4 0 0 1 5 0" stroke="#0B6240" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        )}
      </g>
    </svg>
  );
}
