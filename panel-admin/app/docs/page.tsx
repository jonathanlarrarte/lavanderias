"use client";

import { JetBrains_Mono } from "next/font/google";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AuthGuard } from "@/components/AuthGuard";
import { Card } from "@/components/ui/Card";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
});

const mono = { fontFamily: "var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, monospace" };

const NAV = [
  {
    group: "Mapa",
    items: [
      { id: "overview", label: "Qué es esto" },
      { id: "servicios", label: "Los servicios" },
    ],
  },
  {
    group: "Mecanismos",
    items: [
      { id: "auth", label: "Autenticación — 4 llaves" },
      { id: "mqtt", label: "MQTT" },
      { id: "polling", label: "Polling" },
      { id: "rls", label: "Multi-tenancy y RLS" },
    ],
  },
  {
    group: "Flujos completos",
    items: [
      { id: "flujo-pago", label: "De QR a pago confirmado" },
      { id: "flujo-enrolamiento", label: "Enrolar un dispositivo" },
    ],
  },
  {
    group: "Referencia",
    items: [
      { id: "apis", label: "APIs" },
      { id: "infra", label: "Infraestructura" },
      { id: "hardware", label: "Cablear el relé (GPIO)" },
      { id: "instalar-pi", label: "Instalar en un Pi nuevo" },
    ],
  },
];

function SectionTag({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="mb-2.5 block text-[11px] uppercase tracking-[0.08em] text-ink-faint"
      style={mono}
    >
      {children}
    </span>
  );
}

function HNum({ children }: { children: React.ReactNode }) {
  return (
    <span className="mr-2 text-[15px] font-medium text-accent" style={mono}>
      {children}
    </span>
  );
}

function Callout({
  kind,
  children,
}: {
  kind: "why" | "gotcha" | "real";
  children: React.ReactNode;
}) {
  const styles = {
    why: {
      bg: "rgba(167,139,250,0.10)",
      border: "rgba(167,139,250,0.35)",
      badge: "#a78bfa",
      badgeInk: "#0a0b14",
      mark: "?",
    },
    gotcha: {
      bg: "rgba(251,191,36,0.09)",
      border: "rgba(251,191,36,0.35)",
      badge: "#fbbf24",
      badgeInk: "#1a1206",
      mark: "!",
    },
    real: {
      bg: "rgba(56,189,248,0.10)",
      border: "rgba(56,189,248,0.32)",
      badge: "#38bdf8",
      badgeInk: "#05161a",
      mark: "✓",
    },
  }[kind];

  return (
    <div
      className="my-5 flex gap-3 rounded-xl border p-4 text-[14px] leading-relaxed text-ink-dim"
      style={{ background: styles.bg, borderColor: styles.border }}
    >
      <span
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
        style={{ background: styles.badge, color: styles.badgeInk, ...mono }}
      >
        {styles.mark}
      </span>
      <div className="min-w-0 flex-1 [&>p]:m-0 [&>p+p]:mt-2.5">{children}</div>
    </div>
  );
}

function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="my-4 overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full min-w-[560px] border-collapse text-[13.5px]">{children}</table>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      className="whitespace-nowrap border-b border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-left text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-faint"
      style={mono}
    >
      {children}
    </th>
  );
}

function Td({ children, first }: { children: React.ReactNode; first?: boolean }) {
  return (
    <td
      className={`border-b border-white/[0.07] px-3.5 py-2.5 align-top ${
        first ? "whitespace-nowrap font-medium text-ink" : "text-ink-dim"
      }`}
    >
      {children}
    </td>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code
      className="rounded-[5px] border border-white/[0.07] bg-white/[0.04] px-[6px] py-[1.5px] text-[0.86em] text-[#d8d3fc]"
      style={mono}
    >
      {children}
    </code>
  );
}

function Pre({ children }: { children: string }) {
  return (
    <pre className="my-3.5 overflow-x-auto rounded-[11px] border border-white/[0.07] bg-black/30 p-[14px_16px]">
      <code className="text-[13px] leading-[1.6] text-[#d8d3fc]" style={mono}>
        {children}
      </code>
    </pre>
  );
}

function Method({ kind, children }: { kind: "get" | "post" | "delete" | "patch"; children: string }) {
  const colors = {
    get: { bg: "rgba(56,189,248,0.12)", fg: "#38bdf8" },
    post: { bg: "rgba(167,139,250,0.13)", fg: "#a78bfa" },
    delete: { bg: "rgba(248,113,113,0.10)", fg: "#f87171" },
    patch: { bg: "rgba(236,72,153,0.12)", fg: "#ec4899" },
  }[kind];
  return (
    <span
      className="mr-2 inline-flex items-center rounded-[5px] px-[7px] py-[2px] text-[11.5px] font-semibold tracking-[0.02em]"
      style={{ background: colors.bg, color: colors.fg, ...mono }}
    >
      {children}
    </span>
  );
}

function Endpoint({ method, path }: { method: "get" | "post" | "delete" | "patch"; path: string }) {
  return (
    <div className="mb-1 flex flex-wrap items-baseline gap-x-1 text-[13.3px]" style={mono}>
      <Method kind={method}>{method.toUpperCase()}</Method>
      <code style={mono}>{path}</code>
    </div>
  );
}

function DiagramFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03] p-[18px_10px]"
      style={{ boxShadow: "0 10px 30px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.05)" }}
    >
      {children}
    </div>
  );
}

function Figure({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <figure className="my-6">
      <DiagramFrame>{children}</DiagramFrame>
      <figcaption className="mt-2.5 max-w-[68ch] text-[13px] text-ink-faint">{caption}</figcaption>
    </figure>
  );
}

function NodeBox({
  x,
  y,
  w,
  h,
  title,
  sub,
  variant = "neutral",
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub?: string;
  variant?: "neutral" | "accent" | "cyan";
}) {
  const colors = {
    neutral: { fill: "rgba(255,255,255,0.05)", stroke: "rgba(255,255,255,0.14)" },
    accent: { fill: "rgba(167,139,250,0.13)", stroke: "#a78bfa" },
    cyan: { fill: "rgba(56,189,248,0.12)", stroke: "#38bdf8" },
  }[variant];
  const cx = x + w / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={10} fill={colors.fill} stroke={colors.stroke} />
      <text
        x={cx}
        y={y + h / 2 - (sub ? 6 : -4)}
        textAnchor="middle"
        fontSize="12.5"
        fontWeight={600}
        fill="#eceafc"
        fontFamily="var(--font-space-grotesk), system-ui, sans-serif"
      >
        {title}
      </text>
      {sub && (
        <text
          x={cx}
          y={y + h / 2 + 12}
          textAnchor="middle"
          fontSize="10"
          fill="rgba(236,234,252,0.4)"
          style={mono}
        >
          {sub}
        </text>
      )}
    </g>
  );
}

function useScrollSpy(ids: string[]) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    function onScroll() {
      const pos = window.scrollY + 140;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= pos) current = id;
      }
      setActive(current);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [ids]);
  return active;
}

export default function DocsPage() {
  const allIds = NAV.flatMap((g) => g.items.map((i) => i.id));
  const active = useScrollSpy(allIds);

  return (
    <AuthGuard roles={["super_admin"]}>
      <AppShell title="Documentación" subtitle="Cómo funciona la plataforma, por dentro">
        <div className={`${jetbrainsMono.variable} flex items-start gap-10`}>
          <aside className="sticky top-[30px] hidden w-[220px] shrink-0 self-start lg:block">
            <nav className="flex flex-col gap-4">
              {NAV.map((group) => (
                <div key={group.group}>
                  <div
                    className="px-2.5 pb-1.5 text-[10.5px] uppercase tracking-[0.09em] text-ink-faint"
                    style={mono}
                  >
                    {group.group}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const isActive = active === item.id;
                      return (
                        <a
                          key={item.id}
                          href={`#${item.id}`}
                          className="rounded-[7px] border-l-2 px-2.5 py-1.5 text-[13px] transition-colors"
                          style={{
                            color: isActive ? "#a78bfa" : "rgba(236,234,252,0.7)",
                            background: isActive ? "rgba(167,139,250,0.12)" : "transparent",
                            borderLeftColor: isActive ? "#a78bfa" : "transparent",
                            fontWeight: isActive ? 500 : 400,
                          }}
                        >
                          {item.label}
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          <div className="min-w-0 max-w-[740px] flex-1 pb-24">
            <p className="mb-10 max-w-[62ch] text-[15.5px] leading-relaxed text-ink-dim">
              Una plataforma multi-tenant para que empresas cobren por el uso de sus máquinas
              (sillas de masaje, garras, lo que sea) escaneando un QR con el celular. Este
              documento explica los mecanismos reales: cómo se autentica cada pieza, cómo hablan
              entre sí, y qué pasa exactamente entre que alguien escanea el código y la máquina se
              prende.
            </p>

            {/* ---------- SERVICIOS ---------- */}
            <section id="servicios" className="scroll-mt-6">
              <SectionTag>01 — el mapa</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Los servicios, y de qué es responsable cada uno
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Son nueve piezas independientes que corren en contenedores separados (
                <Code>docker-compose.yml</Code>). Ninguna sabe cómo funciona por dentro la de al
                lado — se hablan por HTTP, MQTT, o un canal de Redis, nunca importando código de
                otra.
              </p>

              <TableWrap>
                <thead>
                  <tr>
                    <Th>Servicio</Th>
                    <Th>Qué es</Th>
                    <Th>De qué es responsable</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td first>api-core</Td>
                    <Td>FastAPI (Python)</Td>
                    <Td>
                      El cerebro: multi-tenancy, las cuatro formas de autenticación, toda la
                      lógica de negocio, la API REST que consume todo lo demás.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>panel-admin</Td>
                    <Td>Next.js</Td>
                    <Td>
                      Esta consola — donde un admin da de alta empresas, dispositivos, planes de
                      precio, y ve facturación. Requiere login (JWT).
                    </Td>
                  </tr>
                  <tr>
                    <Td first>checkout-web</Td>
                    <Td>Next.js</Td>
                    <Td>
                      Lo que ve el cliente final en el celular al escanear el QR — sin login, el
                      token de la URL es la autorización.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>device-agent</Td>
                    <Td>Python, en la Raspberry Pi</Td>
                    <Td>
                      El firmware de la máquina: la pantalla, el relé/pulsos, la máquina de
                      estados de una sesión de cobro.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>mqtt-bridge</Td>
                    <Td>Python</Td>
                    <Td>
                      La <strong className="text-ink">única</strong> pieza con una conexión MQTT
                      persistente — todo lo que el backend le manda o recibe de un dispositivo
                      pasa por acá.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>payments-worker</Td>
                    <Td>Celery</Td>
                    <Td>
                      Conciliación con la pasarela del cliente final. Hoy es mayormente un stub —
                      la integración real (Efí Pay) vive directo en api-core.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>billing-worker</Td>
                    <Td>Celery</Td>
                    <Td>
                      Cobra la <em>suscripción de la plataforma a cada empresa</em> — un flujo de
                      plata completamente separado del que paga el cliente final.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>EMQX</Td>
                    <Td>Broker MQTT</Td>
                    <Td>
                      Por donde pasan todos los mensajes device ⟷ backend. Expone un listener con
                      mTLS real.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>Postgres + TimescaleDB</Td>
                    <Td>Base de datos</Td>
                    <Td>
                      Todo el estado — con Row-Level Security activado a nivel de fila, no solo a
                      nivel de código.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>Redis</Td>
                    <Td>Cache / cola</Td>
                    <Td>
                      Dos trabajos: canal de relay backend→mqtt-bridge, y broker de tareas para
                      los workers de Celery.
                    </Td>
                  </tr>
                </tbody>
              </TableWrap>

              <Callout kind="why">
                <p>
                  <strong className="text-ink">¿Por qué separar checkout-web de panel-admin</strong>{" "}
                  si los dos son Next.js y comparten hasta la paleta de colores? Porque tienen
                  modelos de auth completamente distintos — uno vive detrás de un login, el otro
                  es 100% público. Mezclarlos en la misma app hubiera significado tener rutas
                  públicas y privadas conviviendo en el mismo bundle, mismo dominio, mismo blast
                  radius si algo sale mal.
                </p>
              </Callout>
            </section>

            {/* ---------- AUTH ---------- */}
            <section id="auth" className="mt-16 scroll-mt-6">
              <SectionTag>02 — mecanismos</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Autenticación — cuatro llaves, cuatro superficies
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                No hay un solo sistema de auth: hay cuatro, cada uno pensado para quién lo usa y
                qué tan seguido cambia de manos. Ninguno es &quot;más seguro&quot; que otro en
                abstracto — cada uno es el correcto para su superficie.
              </p>

              <TableWrap>
                <thead>
                  <tr>
                    <Th>Mecanismo</Th>
                    <Th>Quién lo tiene</Th>
                    <Th>Cómo se verifica</Th>
                    <Th>Qué desbloquea</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td first>JWT</Td>
                    <Td>
                      Cualquier usuario logueado acá — el mismo login sirve para super_admin,
                      empresa_admin u operador
                    </Td>
                    <Td>
                      <Code>Authorization: Bearer &lt;jwt&gt;</Code>, firmado con{" "}
                      <Code>API_SECRET_KEY</Code>. Trae <Code>rol</Code> y{" "}
                      <Code>empresa_id</Code> (null solo para super_admin)
                    </Td>
                    <Td>
                      super_admin: todo lo administrativo. empresa_admin/operador:{" "}
                      <Code>/me/*</Code> — solo su propia empresa, nunca reciben un
                      empresa_id por parámetro
                    </Td>
                  </tr>
                  <tr>
                    <Td first>API Key</Td>
                    <Td>Una empresa (una por integración)</Td>
                    <Td>
                      <Code>X-API-Key</Code> — se guarda <em>hasheada</em>, nunca en texto plano
                    </Td>
                    <Td>
                      <Code>POST /sessions</Code> — arrancar un cobro para uno de sus dispositivos
                    </Td>
                  </tr>
                  <tr>
                    <Td first>qr_token</Td>
                    <Td>Nadie &quot;tiene&quot; este — vive en la URL del QR</Td>
                    <Td>
                      Es el valor en sí: 192 bits de entropía (
                      <Code>secrets.token_urlsafe(24)</Code>)
                    </Td>
                    <Td>
                      <Code>GET/POST /checkout/{"{qr_token}"}</Code> — ver y pagar una sesión
                    </Td>
                  </tr>
                  <tr>
                    <Td first>Cert mTLS</Td>
                    <Td>Cada dispositivo, uno propio</Td>
                    <Td>
                      EMQX valida contra la CA propia — <Code>verify_peer</Code> +{" "}
                      <Code>fail_if_no_peer_cert</Code>
                    </Td>
                    <Td>Conectarse a EMQX. Sin cert válido, ni abre el socket TLS</Td>
                  </tr>
                </tbody>
              </TableWrap>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>§</HNum>El qr_token es la parte menos obvia
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                No hay login en checkout-web. El cliente final nunca crea una cuenta, nunca pone
                contraseña. La autorización completa para ver el precio y pagar una sesión es{" "}
                <em>poseer la URL</em> — el mismo modelo de confianza que ya usa la API key o el
                código de emparejamiento de 6 dígitos del dispositivo: un secreto largo y
                aleatorio es, en la práctica, tan fuerte como un login, siempre que:
              </p>
              <ul className="my-3 max-w-[64ch] list-disc space-y-1.5 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>tenga suficiente entropía para que adivinarlo sea inviable,</li>
                <li>tenga un scope acotado (solo sirve para esta sesión, nada más),</li>
                <li>
                  y expire solo (5 minutos por default — <Code>SESSION_TTL_MINUTES</Code>).
                </li>
              </ul>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Por dentro, cuando <Code>GET /checkout/{"{qr_token}"}</Code> recibe la request,
                todavía no sabe de qué empresa es esa sesión — tiene que buscarla primero por el
                token (cruzando todos los tenants) antes de poder aplicar cualquier aislamiento.
                Es exactamente el mismo problema que resolver <Code>X-API-Key</Code>: no hay forma
                de armar una sesión de base de datos ya filtrada por empresa antes de encontrar a
                quién pertenece esa key/token.
              </p>
            </section>

            {/* ---------- MQTT ---------- */}
            <section id="mqtt" className="mt-16 scroll-mt-6">
              <SectionTag>03 — mecanismos</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                MQTT — cómo hablan los dispositivos con el backend
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Los dispositivos nunca hablan HTTP con api-core. Todo lo que va y viene entre una
                máquina física y el backend pasa por MQTT — pero ni siquiera api-core tiene una
                conexión MQTT propia.
              </p>

              <Figure caption="El dispositivo solo confía en EMQX, con su propio certificado. api-core nunca abre un socket MQTT — publica un JSON a Redis, y mqtt-bridge (la única pieza con la conexión real al broker) es quien lo reenvía al topic correcto del dispositivo.">
                <svg
                  viewBox="0 0 680 300"
                  role="img"
                  aria-label="Diagrama: un dispositivo conecta directo a EMQX por mTLS; mqtt-bridge es la única pieza con conexión MQTT persistente y escribe heartbeats a Postgres; api-core nunca toca MQTT directo, publica a un canal de Redis que mqtt-bridge relee y reenvía al dispositivo."
                  className="w-full"
                >
                  <defs>
                    <marker
                      id="arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M0,0 L10,5 L0,10 z" fill="rgba(236,234,252,0.45)" />
                    </marker>
                    <marker
                      id="arrowAccent"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M0,0 L10,5 L0,10 z" fill="#a78bfa" />
                    </marker>
                    <marker
                      id="arrowCyan"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M0,0 L10,5 L0,10 z" fill="#38bdf8" />
                    </marker>
                  </defs>

                  <NodeBox x={16} y={30} w={150} h={60} title="device-agent" sub="en la Raspberry Pi" variant="accent" />
                  <NodeBox x={270} y={30} w={140} h={60} title="EMQX" sub="broker MQTT, mTLS" />
                  <NodeBox x={516} y={30} w={150} h={60} title="mqtt-bridge" sub="única conexión persistente" variant="cyan" />
                  <NodeBox x={516} y={150} w={150} h={60} title="Postgres" sub="heartbeat / status" />
                  <NodeBox x={270} y={150} w={140} h={60} title="Redis" sub="canal mqtt:outbound" />
                  <NodeBox x={16} y={150} w={150} h={60} title="api-core" sub="nunca toca MQTT directo" variant="accent" />

                  <line x1="166" y1="50" x2="270" y2="50" stroke="#a78bfa" markerEnd="url(#arrowAccent)" />
                  <text x="218" y="42" textAnchor="middle" fontSize="11" fill="#a78bfa" fontWeight={600} style={mono}>
                    mTLS · cert propio
                  </text>

                  <line x1="410" y1="60" x2="516" y2="60" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow)" />
                  <text x="463" y="52" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>
                    suscrito heartbeat/status
                  </text>

                  <line x1="591" y1="90" x2="591" y2="150" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow)" />
                  <text x="640" y="123" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>
                    escribe
                  </text>

                  <line x1="516" y1="180" x2="410" y2="180" stroke="#38bdf8" markerEnd="url(#arrowCyan)" />
                  <text x="463" y="172" textAnchor="middle" fontSize="10.5" fill="#38bdf8" style={mono}>
                    lee (subscribe)
                  </text>

                  <line x1="270" y1="180" x2="166" y2="180" stroke="#38bdf8" markerEnd="url(#arrowCyan)" />
                  <text x="218" y="172" textAnchor="middle" fontSize="10.5" fill="#38bdf8" style={mono}>
                    publish(json)
                  </text>

                  <path
                    d="M 340 150 C 340 110, 340 110, 260 55"
                    stroke="rgba(236,234,252,0.45)"
                    strokeDasharray="4 4"
                    fill="none"
                    markerEnd="url(#arrow)"
                  />
                  <text x="245" y="112" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>
                    mqtt-bridge republica
                  </text>
                  <text x="245" y="124" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>
                    → topic real del device
                  </text>
                </svg>
              </Figure>

              <Callout kind="why">
                <p>
                  <strong className="text-ink">¿Por qué api-core no habla MQTT directo?</strong>{" "}
                  Porque api-core puede correr con varias instancias a la vez (o reiniciarse en
                  cualquier momento por un deploy) y una conexión MQTT persistente por instancia
                  sería un lío para coordinar. Con Redis de por medio, cualquier instancia de
                  api-core puede publicar sin preocuparse de si tiene o no una sesión MQTT viva —
                  solo <strong className="text-ink">una</strong> pieza (mqtt-bridge) necesita
                  sostener esa conexión.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>§</HNum>Los topics
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Todo cuelga del mismo prefijo por dispositivo:
              </p>
              <Pre>{"empresas/{empresa_id}/dispositivos/{device_id}/{topic}"}</Pre>

              <TableWrap>
                <thead>
                  <tr>
                    <Th>Topic</Th>
                    <Th>Dirección</Th>
                    <Th>Para qué</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td first>heartbeat</Td>
                    <Td>device → backend</Td>
                    <Td>Ping periódico, payload vacío — solo confirma &quot;sigo vivo&quot;</Td>
                  </tr>
                  <tr>
                    <Td first>status</Td>
                    <Td>device → backend</Td>
                    <Td>
                      <Code>{'{"estado": "idle"|"active"|...}'}</Code>, retenido — el último valor
                      queda disponible para quien se suscriba después
                    </Td>
                  </tr>
                  <tr>
                    <Td first>telemetry</Td>
                    <Td>device → backend</Td>
                    <Td>Eventos puntuales — activaciones, errores</Td>
                  </tr>
                  <tr>
                    <Td first>sessions/+</Td>
                    <Td>backend → device</Td>
                    <Td>
                      Una sesión de cobro cambiando de estado — pendiente (mostrar QR), pagado
                      (activar), expirado
                    </Td>
                  </tr>
                  <tr>
                    <Td first>commands</Td>
                    <Td>backend → device</Td>
                    <Td>Un admin desactivando/reactivando el dispositivo a mano</Td>
                  </tr>
                  <tr>
                    <Td first>license</Td>
                    <Td>backend → device</Td>
                    <Td>
                      La empresa se suspendió/reactivó por facturación — el device deja de generar
                      sesiones
                    </Td>
                  </tr>
                </tbody>
              </TableWrap>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>§</HNum>Detectar un dispositivo caído — dos capas, no una
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                MQTT tiene un mecanismo nativo para esto: el <strong className="text-ink">LWT</strong>{" "}
                (Last Will and Testament) — el dispositivo le dice al broker, al conectarse,
                &quot;si alguna vez pierdo la conexión sin avisar, publicá esto por mí&quot; (
                <Code>status: offline</Code>). Pero el LWT solo dispara con una desconexión TCP
                real — un proceso colgado con el socket todavía técnicamente abierto nunca lo
                activa.
              </p>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Por eso hay una segunda capa: un barrido periódico en mqtt-bridge que marca{" "}
                <Code>offline</Code> cualquier dispositivo sin heartbeat reciente, más allá de lo
                que diga el LWT — encontrado real probando con <Code>docker kill</Code> contra el
                simulador y viendo que un proceso trabado, sin ese barrido, se quedaba
                &quot;activo&quot; para siempre en la base.
              </p>
            </section>

            {/* ---------- POLLING ---------- */}
            <section id="polling" className="mt-16 scroll-mt-6">
              <SectionTag>04 — mecanismos</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Polling — dónde aparece, y por qué no es push en todos lados
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Push (MQTT, webhooks) es la opción por default acá — pero hay tres lugares
                puntuales donde el sistema pregunta activamente en vez de esperar a que le avisen.
                Ninguno es &quot;porque sí&quot;: cada uno es la respuesta a una limitación real.
              </p>

              <div className="my-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">
                    checkout-web · cada 5s
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    <Code>GET /checkout/{"{qr_token}"}</Code> mientras la sesión sigue pendiente.
                    Esto no es solo refrescar la pantalla — cada poll dispara, del lado del
                    servidor, una consulta real al estado de la transacción en Efí Pay.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">
                    Sesiones · expiración perezosa
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    <Code>GET /checkout/{"{qr_token}"}</Code> y <Code>GET /sessions/{"{id}"}</Code>{" "}
                    chequean <Code>expira_at</Code> en cada lectura — si ya venció, la marcan
                    expirada ahí mismo. No hay cron aparte.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">
                    mqtt-bridge · barrido periódico
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Backstop del LWT — sin este barrido un proceso colgado con el socket vivo se
                    queda &quot;en línea&quot; en la base para siempre.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">
                    device-agent · polling de respaldo
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    <Code>GET /enrollments/{"{id}"}</Code> mientras espera que un admin lo
                    vincule — el push por MQTT llega solo si el device ya tiene identidad.
                  </p>
                </Card>
              </div>

              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">
                    La razón real del polling de pagos, sin maquillar:
                  </strong>{" "}
                  el webhook de Efí Pay (<Code>POST /webhooks/efipay</Code>) existe, verifica
                  firma HMAC-SHA256 correctamente, y en teoría hace todo lo que tiene que hacer —
                  pero en el primer pago real de prueba nunca llegó. Nada en los logs, la tabla{" "}
                  <Code>webhooks_log</Code> vacía. La causa más probable: la URL del webhook hoy
                  es HTTP plano (todavía no hay dominio/TLS en ningún lado de este proyecto), y
                  muchas pasarelas de pago simplemente no llaman webhooks que no sean HTTPS.
                </p>
                <p>
                  En vez de bloquear todo el flujo de pago hasta tener un dominio real, se armó el
                  respaldo: <Code>sessions.efipay_payment_id</Code> guarda el id que devuelve Efí
                  Pay al crear el pago, y cada poll de <Code>GET /checkout/{"{qr_token}"}</Code> —
                  que checkout-web ya hacía cada 5s esperando que el estado cambiara — ahora
                  también consulta <Code>POST /payment/transaction-status/{"{id}"}</Code> directo.
                  El webhook se deja tal cual: si algún día hay TLS, empieza a andar solo.
                </p>
              </Callout>
            </section>

            {/* ---------- RLS ---------- */}
            <section id="rls" className="mt-16 scroll-mt-6">
              <SectionTag>05 — mecanismos</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Multi-tenancy — aislado en la base, no solo en el código
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Cada empresa ve solo sus propios dispositivos, sesiones, facturas. Eso se podría
                hacer con un <Code>WHERE empresa_id = ...</Code> en cada query — pero un solo query
                olvidado sería una fuga de datos entre empresas. Acá el aislamiento vive un nivel
                más abajo: en Postgres mismo, con{" "}
                <strong className="text-ink">Row-Level Security</strong>.
              </p>
              <ul className="my-3 max-w-[64ch] list-disc space-y-1.5 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>
                  Toda tabla que cuelga de una empresa tiene <Code>empresa_id</Code>, y una policy
                  de RLS que solo deja ver/tocar filas donde esa columna matchea la empresa activa
                  de la sesión de base de datos.
                </li>
                <li>
                  Esa &quot;empresa activa&quot; se fija con{" "}
                  <Code>set_config(&apos;app.current_empresa_id&apos;, ..., true)</Code> apenas se
                  abre la sesión — usando un parámetro real, nunca interpolando el UUID a mano.
                </li>
                <li>
                  Hay dos roles de base de datos: uno normal (<Code>app_service</Code>, sin
                  privilegios especiales) y un bypass explícito (<Code>app.is_admin</Code>) para
                  las pocas operaciones que genuinamente cruzan tenants por diseño — dar de alta
                  una empresa nueva, o buscar una sesión por <Code>qr_token</Code> cuando todavía
                  no se sabe de quién es.
                </li>
              </ul>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                La diferencia práctica: aunque alguien se equivoque escribiendo un endpoint nuevo
                y se olvide el filtro por empresa, la fila de otra empresa simplemente{" "}
                <strong className="text-ink">no existe</strong> desde el punto de vista de esa
                conexión — no es una fuga silenciosa, es un 404.
              </p>
            </section>

            {/* ---------- FLUJO DE PAGO ---------- */}
            <section id="flujo-pago" className="mt-16 scroll-mt-6">
              <SectionTag>06 — flujo completo</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                De QR escaneado a máquina activada
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                El recorrido completo, con todos los saltos reales entre servicios.
              </p>

              <Figure caption="El camino violeta es el que confirma el pago en la práctica hoy — el webhook (línea punteada) está implementado y verificado por firma, pero depende de HTTPS que este proyecto todavía no tiene desplegado.">
                <svg
                  viewBox="0 0 720 640"
                  role="img"
                  aria-label="Diagrama de flujo: se crea una sesión de pago, el QR aparece en el dispositivo, el cliente escanea y abre checkout-web, paga en la página hosteada de Efí Pay, y la confirmación llega por webhook o, como respaldo, por el polling de checkout-web."
                  className="w-full"
                >
                  <defs>
                    <marker id="arrow3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M0,0 L10,5 L0,10 z" fill="rgba(236,234,252,0.45)" />
                    </marker>
                    <marker id="arrow3Accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M0,0 L10,5 L0,10 z" fill="#a78bfa" />
                    </marker>
                  </defs>

                  <NodeBox x={20} y={10} w={230} h={46} title="POST /sessions (api-core)" variant="accent" />
                  <line x1="135" y1="56" x2="135" y2="90" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="220" y="76" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>crea sesión, publica a Redis</text>

                  <NodeBox x={20} y={90} w={230} h={46} title="MQTT → device-agent" variant="cyan" />
                  <line x1="135" y1="136" x2="135" y2="170" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="235" y="156" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>pantalla física muestra el QR</text>

                  <NodeBox x={20} y={170} w={230} h={46} title="Cliente escanea con el celular" />
                  <line x1="135" y1="216" x2="135" y2="250" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="290" y="236" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>GET /checkout/{"{qr_token}"} — sin login</text>

                  <NodeBox x={20} y={250} w={230} h={46} title="checkout-web muestra precio" variant="accent" />
                  <line x1="135" y1="296" x2="135" y2="330" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="255" y="316" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>toca &quot;Pagar&quot;</text>

                  <NodeBox x={20} y={330} w={230} h={46} title="Redirect a checkout de Efí Pay" />
                  <line x1="135" y1="376" x2="135" y2="410" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="270" y="396" textAnchor="middle" fontSize="10" fill="rgba(236,234,252,0.55)" style={mono}>paga en su página — sin ver la tarjeta</text>

                  <NodeBox x={20} y={410} w={230} h={46} title="Efí Pay aprueba el pago" />

                  <path d="M 135 456 L 135 500 L 400 500 L 400 520" fill="none" stroke="rgba(236,234,252,0.4)" strokeDasharray="4 4" markerEnd="url(#arrow3)" />
                  <text x="400" y="493" textAnchor="middle" fontSize="10" fill="rgba(236,234,252,0.5)" style={mono}>webhook (necesita HTTPS)</text>

                  <path d="M 135 456 L 135 520" fill="none" stroke="#a78bfa" markerEnd="url(#arrow3Accent)" />
                  <text x="60" y="490" textAnchor="middle" fontSize="10.5" fill="#a78bfa" fontWeight={600} style={mono}>poll 5s</text>
                  <text x="60" y="502" textAnchor="middle" fontSize="10.5" fill="#a78bfa" fontWeight={600} style={mono}>(respaldo real)</text>

                  <NodeBox x={20} y={520} w={230} h={46} title="Sesión → pagado" variant="accent" />
                  <NodeBox x={290} y={520} w={230} h={46} title="POST /webhooks/efipay" sub="firma verificada, si llega" />

                  <line x1="405" y1="566" x2="270" y2="566" stroke="rgba(236,234,252,0.4)" strokeDasharray="4 4" markerEnd="url(#arrow3)" />

                  <line x1="135" y1="566" x2="135" y2="600" stroke="#a78bfa" markerEnd="url(#arrow3Accent)" />
                  <text x="280" y="586" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>Transaction + MQTT → device</text>

                  <NodeBox x={20} y={600} w={230} h={22} title="" variant="cyan" />
                  <text x="135" y="614" textAnchor="middle" fontSize="9.5" fill="rgba(236,234,252,0.55)" style={mono}>relé ON / cuenta regresiva / pulsos</text>
                </svg>
              </Figure>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>1</HNum>Se crea la sesión de cobro
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                <Code>POST /sessions</Code> (con la <Code>X-API-Key</Code> de la empresa) recibe
                un <Code>device_id</Code> y un <Code>pricing_plan_id</Code>. Genera un{" "}
                <Code>qr_token</Code> nuevo, arma <Code>checkout_url</Code> apuntando a
                checkout-web, guarda la fila (5 minutos de <Code>expira_at</Code> por default) y
                publica al canal de Redis.
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>2</HNum>El dispositivo se entera y muestra el QR
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                mqtt-bridge relee el mensaje de Redis y lo republica en{" "}
                <Code>sessions/{"{id}"}</Code> del topic real del device. La máquina de estados de
                device-agent recibe el evento y le pide a la pantalla que dibuje el QR — sin tocar
                la base de datos, sin llamar a ninguna API: solo reacciona a lo que llega por
                MQTT.
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>3</HNum>El cliente paga en la página hosteada de Efí Pay
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Al tocar &quot;Pagar&quot;, checkout-web llama{" "}
                <Code>POST /checkout/{"{qr_token}"}/pay</Code>. Ahí, api-core le pide a Efí Pay un{" "}
                <Code>generate-payment</Code> con <Code>checkout_type: redirect</Code> — eso
                devuelve una URL hosteada por Efí donde el cliente completa el pago.{" "}
                <strong className="text-ink">Nunca vemos un número de tarjeta</strong> — ni
                checkout-web ni api-core lo tocan en ningún momento, lo recolecta esa página.
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>4</HNum>La confirmación — dos caminos, uno de respaldo del otro
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Cuando Efí Pay aprueba el pago, hay dos formas de que nuestro sistema se entere:
                su webhook llamando a <Code>POST /webhooks/efipay</Code> (implementado, firma
                verificada) — o, si eso no llega, el próximo poll de{" "}
                <Code>GET /checkout/{"{qr_token}"}</Code> consultando el estado real directo.
                Cualquiera de los dos termina en el mismo lugar:{" "}
                <Code>mark_session_paid()</Code>, que marca la sesión pagada, registra la{" "}
                <Code>Transaction</Code>, y publica el mensaje final por MQTT.
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>5</HNum>La máquina se activa
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                device-agent recibe el pago confirmado y ahí sí actúa físicamente: si la modalidad
                es <Code>tiempo</Code>, prende el relé y muestra una cuenta regresiva; si es{" "}
                <Code>intentos</Code>, emite esa cantidad de pulsos. Termina, vuelve a{" "}
                <Code>idle</Code>, listo para la próxima.
              </p>
            </section>

            {/* ---------- ENROLAMIENTO ---------- */}
            <section id="flujo-enrolamiento" className="mt-16 scroll-mt-6">
              <SectionTag>07 — flujo completo</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Cómo un dispositivo nuevo consigue su identidad
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Antes de poder cobrar nada, un dispositivo nuevo necesita un certificado propio
                para hablarle a EMQX por mTLS. Nunca lo genera un humano a mano — se lo gana él
                solo, en su primer boot.
              </p>
              <ol className="my-3 max-w-[64ch] list-decimal space-y-2 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>
                  El device-agent genera su propio par de claves{" "}
                  <strong className="text-ink">localmente</strong> — la clave privada nunca sale
                  de la Raspberry Pi.
                </li>
                <li>
                  Arma un CSR con esa clave y se lo manda a <Code>POST /enrollments</Code> —
                  todavía no tiene certificado, así que esta única llamada va sin auth.
                </li>
                <li>
                  Muestra un código de 6 dígitos en su pantalla física y se queda haciendo poll a{" "}
                  <Code>GET /enrollments/{"{id}"}</Code>, esperando.
                </li>
                <li>
                  Un admin humano lee ese código y lo ingresa acá en panel-admin (
                  <Code>POST /companies/{"{id}"}/enrollments/link</Code>) — ese paso decide a qué
                  empresa pertenece este dispositivo.
                </li>
                <li>
                  api-core firma el CSR con la{" "}
                  <strong className="text-ink">CA propia de la plataforma</strong> (su clave
                  privada nunca sale de un volumen Docker aparte) y deja el certificado listo.
                </li>
                <li>
                  El próximo poll del device se lo lleva, lo guarda, y desde ahí se conecta a EMQX
                  con ese certificado real — mTLS de punta a punta, no un token compartido.
                </li>
              </ol>
            </section>

            {/* ---------- APIS ---------- */}
            <section id="apis" className="mt-16 scroll-mt-6">
              <SectionTag>08 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                APIs, agrupadas por quién las llama
              </h2>

              <h3 className="mt-8 mb-2.5 font-display text-[16px] font-semibold">
                <HNum>§</HNum>Panel admin — requiere JWT
              </h3>
              <Card>
                <Endpoint method="post" path="/companies" />
                <Endpoint method="post" path="/companies/{id}/api-keys" />
                <Endpoint method="get" path="/companies/{id}/devices" />
                <Endpoint method="post" path="/companies/{id}/devices" />
                <Endpoint method="post" path="/companies/{id}/enrollments/link" />
                <Endpoint method="get" path="/companies/{id}/pricing-plans" />
                <Endpoint method="post" path="/companies/{id}/pricing-plans" />
                <Endpoint method="delete" path="/companies/{id}/pricing-plans/{plan_id}" />
                <Endpoint method="patch" path="/companies/{id}/ambiente" />
                <Endpoint method="get" path="/companies/{id}/stats" />
              </Card>

              <h3 className="mt-8 mb-2.5 font-display text-[16px] font-semibold">
                <HNum>§</HNum>Empresa — requiere X-API-Key
              </h3>
              <Card>
                <Endpoint method="post" path="/sessions" />
                <Endpoint method="get" path="/sessions/{id}" />
                <Endpoint method="get" path="/pricing-plans" />
                <Endpoint method="post" path="/pricing-plans" />
              </Card>

              <h3 className="mt-8 mb-2.5 font-display text-[16px] font-semibold">
                <HNum>§</HNum>Público — el token de la URL es la autorización
              </h3>
              <Card>
                <Endpoint method="get" path="/checkout/{qr_token}" />
                <Endpoint method="post" path="/checkout/{qr_token}/pay" />
                <Endpoint method="post" path="/enrollments" />
                <Endpoint method="get" path="/enrollments/{id}" />
              </Card>

              <h3 className="mt-8 mb-2.5 font-display text-[16px] font-semibold">
                <HNum>§</HNum>Servidor a servidor — nunca lo llama un humano
              </h3>
              <Card>
                <Endpoint method="post" path="/webhooks/efipay" />
                <p className="mt-2 text-[13.3px] text-ink-dim">
                  Verificado por el header <Code>Signature</Code> (HMAC-SHA256 del body, key =
                  token de webhooks del comercio) — nunca por sesión ni API key.
                </p>
              </Card>
            </section>

            {/* ---------- INFRA ---------- */}
            <section id="infra" className="mt-16 scroll-mt-6">
              <SectionTag>09 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Infraestructura — cómo está desplegado hoy
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Todo corre en un único VPS vía <Code>docker-compose</Code>. Sin dominio ni TLS
                todavía en ningún servicio — cada uno se expone por IP:puerto directo, lo que ya
                trajo un par de lecciones reales.
              </p>

              <TableWrap>
                <thead>
                  <tr>
                    <Th>Servicio</Th>
                    <Th>Puerto</Th>
                    <Th>Expuesto a</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <Td first>api-core</Td>
                    <Td>8000</Td>
                    <Td>Internet — lo llaman panel-admin, checkout-web, e integraciones por API key</Td>
                  </tr>
                  <tr>
                    <Td first>panel-admin</Td>
                    <Td>3000</Td>
                    <Td>Internet — esta consola</Td>
                  </tr>
                  <tr>
                    <Td first>checkout-web</Td>
                    <Td>3001</Td>
                    <Td>Internet — lo que abre el cliente final desde el QR</Td>
                  </tr>
                  <tr>
                    <Td first>EMQX (plano)</Td>
                    <Td>1883</Td>
                    <Td>Internet — solo desarrollo/pruebas rápidas</Td>
                  </tr>
                  <tr>
                    <Td first>EMQX (mTLS)</Td>
                    <Td>8883</Td>
                    <Td>Internet — lo que usan los dispositivos reales</Td>
                  </tr>
                  <tr>
                    <Td first>Postgres</Td>
                    <Td>5432</Td>
                    <Td>Solo la red interna de Docker</Td>
                  </tr>
                </tbody>
              </TableWrap>

              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">Este VPS tiene dos firewalls, no uno.</strong>{" "}
                  Además del <Code>ufw</Code> del sistema operativo, el proveedor (Contabo) tiene
                  su propio firewall de red, configurado desde su panel web — completamente
                  aparte, invisible desde la terminal. Un puerto puede responder perfecto probado
                  desde el propio VPS y aun así estar bloqueado para cualquiera que se conecte
                  desde afuera de verdad. Hay que abrir cada puerto nuevo en los dos lugares.
                </p>
              </Callout>

              <Callout kind="real">
                <p>
                  <strong className="text-ink">Confirmado en hardware real</strong>, no solo en el
                  dev server: device-agent corriendo en una Raspberry Pi Zero 2W de verdad —
                  pantalla SPI (ILI9341), actuadores por GPIO, enrolamiento con certificado, y
                  conexión mTLS a EMQX, todo junto, de punta a punta.
                </p>
              </Callout>
            </section>

            {/* ---------- HARDWARE / GPIO ---------- */}
            <section id="hardware" className="mt-16 scroll-mt-6">
              <SectionTag>10 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Cablear el relé — a qué GPIO, y por qué justo ese
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Un solo relé, un solo pin (<Code>PULSE_PIN</Code>), para cualquier tipo de máquina
                (ver la sección de polling/flujo de pago para el porqué). El pin elegido no es
                arbitrario — tiene que estar libre tanto <em>eléctricamente</em> como{" "}
                <em>físicamente</em>, y esas dos cosas no son lo mismo acá.
              </p>

              <Figure caption="La pantalla LCDWIKI es un HAT de 26 pines: se enchufa directo sobre el header de 40 pines de la Pi y tapa esos 26 físicamente, aunque solo use 6 de ellos del lado eléctrico. Cualquier cable nuevo (el relé incluido) tiene que ir en un pin 27 o más, que sobresale del borde de la placa.">
                <svg
                  viewBox="0 0 480 330"
                  role="img"
                  aria-label="Esquema: los pines 1 a 26 quedan tapados físicamente por el HAT de la pantalla, aunque solo 6 de ellos (RST, DC, CS, y los tres de SPI) se usan de verdad. El relé se conecta en el pin 31 (GPIO6) para la señal y el pin 34 para GND, ambos en la zona libre (pines 27 a 40) que sobresale del borde de la pantalla."
                  className="w-full"
                >
                  <rect
                    x="20"
                    y="20"
                    width="440"
                    height="130"
                    rx="12"
                    fill="rgba(251,191,36,0.07)"
                    stroke="rgba(251,191,36,0.35)"
                  />
                  <text x="40" y="46" fontSize="13" fontWeight={600} fill="#fbbf24" fontFamily="var(--font-space-grotesk), system-ui, sans-serif">
                    Pines 1–26 — tapados por el HAT de la pantalla
                  </text>
                  <text x="40" y="68" fontSize="11" fill="rgba(236,234,252,0.6)" style={mono}>
                    De estos 26, solo 6 se usan de verdad:
                  </text>
                  <text x="40" y="86" fontSize="11" fill="rgba(236,234,252,0.6)" style={mono}>
                    13 (RST) · 15 (DC) · 19/21/23 (SPI) · 24 (CS)
                  </text>
                  <text x="40" y="108" fontSize="11" fill="rgba(236,234,252,0.5)" style={mono}>
                    Los otros 20 quedan libres del lado eléctrico —
                  </text>
                  <text x="40" y="124" fontSize="11" fill="rgba(236,234,252,0.5)" style={mono}>
                    pero sin espacio físico para meter un jumper igual.
                  </text>
                  <text x="440" y="46" textAnchor="end" fontSize="20" fontWeight={700} fill="rgba(251,191,36,0.5)" fontFamily="var(--font-space-grotesk), system-ui, sans-serif">
                    ✕
                  </text>

                  <rect
                    x="20"
                    y="170"
                    width="440"
                    height="140"
                    rx="12"
                    fill="rgba(167,139,250,0.09)"
                    stroke="#a78bfa"
                  />
                  <text x="40" y="196" fontSize="13" fontWeight={600} fill="#a78bfa" fontFamily="var(--font-space-grotesk), system-ui, sans-serif">
                    Pines 27–40 — libres, accesibles
                  </text>
                  <text x="440" y="196" textAnchor="end" fontSize="20" fontWeight={700} fill="#a78bfa" fontFamily="var(--font-space-grotesk), system-ui, sans-serif">
                    ✓
                  </text>

                  <circle cx="52" cy="228" r="7" fill="#a78bfa" />
                  <text x="70" y="233" fontSize="13" fill="#eceafc" style={mono}>
                    Pin 31 (GPIO6) → <tspan fill="#a78bfa" fontWeight={600}>IN</tspan> del relé
                  </text>

                  <circle cx="52" cy="258" r="7" fill="rgba(236,234,252,0.55)" />
                  <text x="70" y="263" fontSize="13" fill="#eceafc" style={mono}>
                    Pin 34 → <tspan fill="rgba(236,234,252,0.8)" fontWeight={600}>GND</tspan> del relé
                  </text>

                  <text x="40" y="290" fontSize="11" fill="rgba(236,234,252,0.5)" style={mono}>
                    VCC (5V): no hay ninguno libre acá abajo — hay que
                  </text>
                  <text x="40" y="304" fontSize="11" fill="rgba(236,234,252,0.5)" style={mono}>
                    tomarlo del pin 2/4, con un cable soldado antes de enchufar la pantalla.
                  </text>
                </svg>
              </Figure>

              <div className="my-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">IN</h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Pin físico <strong className="text-ink">31</strong> — <Code>GPIO6</Code>,{" "}
                    <Code>PULSE_PIN</Code> en <Code>device-agent/.env</Code>.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">GND</h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Pin físico <strong className="text-ink">34</strong> (cualquier GND del bloque
                    27-40 sirve igual — 30 o 39 también).
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">VCC</h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Pin físico <strong className="text-ink">2 o 4</strong> (5V) — tapado por la
                    pantalla, necesita un cable soldado a esa pata del header antes de enchufarla.
                  </p>
                </Card>
              </div>

              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">
                    Lo que tapa la pantalla no es lo mismo que lo que usa.
                  </strong>{" "}
                  Es fácil asumir que, si un pin no aparece en <Code>DISPLAY_DC_PIN</Code>/
                  <Code>DISPLAY_RST_PIN</Code>/etc., está libre para cualquier otra cosa. Eso vale
                  del lado eléctrico, pero esta pantalla es un HAT que se enchufa directo sobre el
                  header — su placa cubre físicamente los pines 1 a 26 enteros, sin header de
                  paso-through arriba para acceder a los que no usa. El primer default de{" "}
                  <Code>PULSE_PIN</Code> (GPIO23, pin físico 16) caía justo ahí — nunca se hubiera
                  podido cablear sin desarmar la pantalla. Con cualquier HAT que cubra parte del
                  header, hay que chequear el rango que tapa <em>físicamente</em>, no solo qué
                  señales usa.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>§</HNum>Cómo funcionan estos sistemas de crédito por pulso
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Es un estándar viejo y establecido, heredado de los aceptadores de monedas
                mecánicos — tanto en garras/arcade como en sillas de masaje coin-op. La placa de
                la máquina espera un cierre de contacto momentáneo en su línea de crédito: cada
                pulso suma 1 crédito (salvo que la placa tenga configurado un multiplicador
                propio — casi siempre 1:1). Un relé es la forma correcta de simularlo, imitando
                el switch del aceptador real — nunca hace falta tocar la electrónica de la
                máquina en sí.
              </p>
              <ul className="my-3 max-w-[64ch] list-disc space-y-1.5 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>
                  <strong className="text-ink">Timing típico de la industria:</strong> 50–150ms de
                  pulso, con un espacio similar entre pulsos. Muy rápido arriesga que la placa
                  fusione dos pulsos en un crédito (debounce); muy lento hace que cargar varios
                  créditos tarde de más.
                </li>
                <li>
                  <strong className="text-ink">Multiplicador de crédito:</strong> se configura EN
                  la máquina (no en la Pi) — confirmar que esté en 1:1 antes de asumir que
                  &quot;3 intentos comprados&quot; son 3 créditos reales.
                </li>
                <li>
                  <strong className="text-ink">El timing es configurable por dispositivo</strong>{" "}
                  desde el panel (<Code>/mi-empresa</Code> o el detalle de empresa) sin tocar el{" "}
                  <Code>.env</Code> de la Pi — ver la sección de polling/flujo de pago para el
                  detalle de cómo viaja ese valor por MQTT.
                </li>
              </ul>
            </section>

            <section id="instalar-pi" className="mt-16 scroll-mt-6">
              <SectionTag>11 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Instalar el firmware en un Raspberry Pi nuevo
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Un solo script deja todo listo — instala dependencias, detecta el hardware,
                escribe la configuración de red, levanta Tailscale para poder administrarlo a
                distancia, y deja el firmware arrancando solo en cada boot. Pensado para clonar el
                mismo setup en cuanta Pi Zero 2W haga falta sin repetir pasos a mano.
              </p>

              <Callout kind="real">
                <p>
                  Confirmado de punta a punta contra hardware físico real, incluida una vuelta
                  completa de debugging en vivo (no solo el camino feliz): pantalla, relé,
                  enrolamiento con certificado, conexión MQTT/mTLS, el hotspot de configuración de
                  WiFi, y acceso remoto por Tailscale — todo probado en una Pi Zero 2W de verdad,
                  con varios bugs reales encontrados y corregidos en el camino (ver los callouts
                  de &quot;encontrado real&quot; más abajo).
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>1</HNum>Preparar la SD
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Raspberry Pi OS Lite (64-bit) con Raspberry Pi Imager. En las opciones avanzadas
                del Imager (el ícono de engranaje) conviene precargar hostname, usuario/SSH y,
                si se tiene a mano, la red WiFi del local — ahorra el paso 4 de abajo. Sin eso
                también funciona: el propio firmware arma un hotspot de configuración en el
                primer boot.
              </p>
              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">Si en vez de Raspberry Pi OS se usa Ubuntu Server
                  (para Raspberry Pi)</strong>, la gestión de red cambia: Ubuntu usa{" "}
                  <Code>netplan</Code> como capa declarativa arriba de NetworkManager. netplan
                  puede generar su PROPIO perfil de conexión para la misma red WiFi (con nombre{" "}
                  <Code>netplan-wlan0-&lt;ssid&gt;</Code>) además de cualquier perfil que se cree a
                  mano o por el portal — y ese perfil de netplan puede tener su propio{" "}
                  <Code>autoconnect</Code> activado por separado, compitiendo con el otro.
                  Encontrado real: se desactivó el perfil &quot;de siempre&quot; para forzar una
                  prueba del hotspot y la Pi igual se reconectó sola — era el perfil de netplan,
                  no el que se había tocado. Si pasa algo parecido, revisar con{" "}
                  <Code>nmcli -f NAME,TYPE,AUTOCONNECT,DEVICE connection show</Code> si hay dos
                  perfiles para la misma red y desactivar los dos.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>2</HNum>Clonar el repo y correr el instalador
              </h3>
              <Pre>{`ssh pi@<ip-de-la-pi>   # o directo por teclado/monitor

git clone https://github.com/jonathanlarrarte/redemption-QR.git
cd redemption-QR/device-agent
./scripts/bootstrap-pi.sh`}</Pre>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                El script instala <Code>uv</Code> + Python 3.12 (aislado del Python de sistema),
                habilita SPI para la pantalla, instala las dependencias del proyecto, y pregunta 3
                dominios (API, checkout-web, MQTT) — los defaults ya apuntan a la infraestructura
                real de la plataforma, así que en la mayoría de los casos alcanza con tocar{" "}
                <Code>Enter</Code> tres veces. Después pregunta si instalar como servicios systemd
                (<Code>wifi-portal.service</Code> + <Code>device-agent.service</Code>) — conviene
                que sí, así arranca solo en cada boot sin tener que loguearse a mano. Al final
                pregunta si instalar Tailscale — ver paso 5.
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>3</HNum>Cablear la pantalla y el relé
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Ver la sección <a href="#hardware" className="text-accent hover:underline">
                Cablear el relé (GPIO)
                </a>{" "}
                más arriba — pantalla ILI9341 en el header de 40 pines (la cubre físicamente del 1
                al 26), relé en pin físico 31 (<Code>GPIO6</Code>) + GND en el 34.
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>4</HNum>WiFi (solo si no vino precargado en el paso 1)
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Si al prender no encuentra ninguna red conocida en 45 segundos, levanta solo un
                hotspot propio <Code>QR-Setup-XXXX</Code> (contraseña <Code>qrpagos1234</Code>,
                ver <Code>device-agent/app/wifi_portal/__main__.py</Code>) y lo muestra en su
                pantalla — con la IP real (normalmente <Code>10.42.0.1</Code>, el default de
                NetworkManager para hotspots &quot;shared&quot;, pero la pantalla siempre muestra
                la real, nunca asumirla fija). Conectate a ese hotspot desde el celular, abrí la IP
                que diga la pantalla, elegí la red del local de la lista (o escribila a mano) y
                poné la contraseña.
              </p>
              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">
                    La página del celular se queda en &quot;Conectando…&quot; para siempre — es
                    esperable, no un error.
                  </strong>{" "}
                  El mismo WiFi que sirve el formulario es el que se corta apenas el dispositivo
                  empieza a asociarse a la red real (una sola antena, no puede estar en las dos
                  redes a la vez) — así que no hay forma de que el navegador del celular reciba
                  una confirmación de éxito o fracaso. La confirmación real está en la{" "}
                  <strong className="text-ink">pantalla física</strong> del dispositivo, 10-20
                  segundos después de mandar el formulario (puede tardar un poco más la primera
                  vez) — si conectó bien pasa a la pantalla normal de inicio; si falló, muestra el
                  motivo (contraseña incorrecta, red no encontrada, etc.).
                </p>
              </Callout>
              <Callout kind="real">
                <p>
                  <strong className="text-ink">Encontrado real:</strong> el hotspot de un celular
                  suele transmitir en 5GHz por default — el chip WiFi de la Pi Zero 2W es{" "}
                  <strong className="text-ink">solo 2.4GHz</strong>, nunca lo va a ver. Para
                  probar el portal con el hotspot de un celular, forzar la banda 2.4GHz en la
                  configuración del hotspot del teléfono (o directamente usar una red real de
                  2.4GHz, mucho más representativo del caso de uso real igual).
                </p>
              </Callout>
              <Callout kind="why">
                <p>
                  <strong className="text-ink">¿Cómo cambio la Pi a otra red WiFi después?</strong>{" "}
                  El portal de arriba solo se prende automáticamente cuando NO hay ninguna red
                  conocida — si ya está conectada a una red y hay que pasarla a otra, lo más
                  simple es por SSH (mientras siga en la red vieja):{" "}
                  <Code>sudo nmcli device wifi connect &quot;RED_NUEVA&quot; password
                  &quot;contraseña&quot;</Code>. Sin SSH a mano, apagar/sacar de rango la red
                  vieja y reiniciar la Pi hace que a los 45s sin conectar vuelva a prender el
                  hotspot de configuración.
                </p>
                <p>
                  <strong className="text-ink">
                    Nunca correr <Code>nmcli connection down/delete</Code> sobre la red que está
                    usando la sesión SSH actual
                  </strong>{" "}
                  para forzar una prueba — corta la única conexión de la Pi (local, y Tailscale
                  también, que depende de la misma salida a internet) al instante, sin ninguna
                  forma de deshacerlo desde esa misma sesión. La única salida en ese caso es un
                  corte de energía físico. Para probar el hotspot de forma segura, el camino es
                  reiniciar la Pi (no bajar la conexión a mano) después de desactivar el{" "}
                  <Code>autoconnect</Code> de la red conocida.
                </p>
              </Callout>
              <Callout kind="gotcha">
                <p>
                  Si el portal dice que no pudo conectar, el motivo real que devolvió{" "}
                  <Code>nmcli</Code> queda en los logs, no solo en la pantalla:{" "}
                  <Code>sudo journalctl -u wifi-portal -b | grep conexion_real_fallo</Code>.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>5</HNum>Administración remota con Tailscale
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Un dispositivo instalado en el local de un cliente no tiene IP pública ni puerto
                abierto — sin esto, entrar por SSH requiere estar en la misma red física.{" "}
                <Code>bootstrap-pi.sh</Code> ofrece instalarlo al final (mismo patrón de pregunta
                que los servicios systemd y ya hace los pasos 1-2 de abajo); esto es el detalle
                paso a paso, también útil para anclar a mano una Pi que ya está instalada.
              </p>

              <h4 className="mt-6 mb-2 text-[15px] font-semibold text-ink">
                5.1 — Instalar el cliente
              </h4>
              <Pre>{`curl -fsSL https://tailscale.com/install.sh | sh`}</Pre>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Detecta la distro sola y deja <Code>tailscaled</Code> corriendo como servicio
                systemd (arranca solo en cada boot, no hace falta tocar nada más para eso).
                Requiere que la Pi ya tenga salida a internet por la WiFi real del paso 4 — en
                modo hotspot todavía no tiene por dónde salir.
              </p>

              <h4 className="mt-6 mb-2 text-[15px] font-semibold text-ink">
                5.2 — Loguearse y ponerle nombre
              </h4>
              <Pre>{`sudo tailscale up --hostname=qr-pagos-<algo>`}</Pre>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Imprime un link de login — abrilo una sola vez desde cualquier dispositivo
                logueado en la misma cuenta de Tailscale que se vaya a usar para administrar esto
                (celular, notebook, lo que sea). <Code>--hostname</Code> es el nombre con el que
                va a aparecer en el tailnet — usar algo que identifique el dispositivo (ej.{" "}
                <Code>qr-pagos-local-centro</Code>), no el default genérico.
              </p>

              <h4 className="mt-6 mb-2 text-[15px] font-semibold text-ink">
                5.3 — Confirmar que quedó registrado
              </h4>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Entrar a{" "}
                <a
                  href="https://login.tailscale.com/admin/machines"
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  login.tailscale.com/admin/machines
                </a>{" "}
                con la misma cuenta — el dispositivo nuevo tiene que aparecer en la lista,{" "}
                <Code>Connected</Code>, con el hostname del paso anterior. Si no aparece, el login
                del paso 5.2 no se completó (volver a correr <Code>tailscale up</Code>).
              </p>

              <h4 className="mt-6 mb-2 text-[15px] font-semibold text-ink">
                5.4 — Desactivar la expiración de la clave
              </h4>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                En la misma consola, abrir el dispositivo → menú <Code>⋯</Code> →{" "}
                <Code>Disable key expiry</Code>.
              </p>
              <Callout kind="why">
                <p>
                  Por default, Tailscale hace vencer la sesión de cada dispositivo cada 180 días
                  — pasado eso, deja de conectarse al tailnet hasta volver a abrir el link de
                  login a mano. Para un dispositivo en el local de un cliente, sin nadie ahí para
                  hacer ese click, eso significa perder el acceso remoto justo cuando se necesita.
                  Desactivarla una vez acá evita el problema.
                </p>
              </Callout>

              <h4 className="mt-6 mb-2 text-[15px] font-semibold text-ink">
                5.5 — Probar la conexión
              </h4>
              <Pre>{`ssh validator@qr-pagos-<algo>`}</Pre>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Mismo usuario y clave SSH de siempre, por el nombre de Tailscale en vez de la IP
                local — anda desde cualquier red (datos móviles, otro WiFi, lo que sea), sin abrir
                ningún puerto ni necesitar IP pública.
              </p>
              <Callout kind="gotcha">
                <p>
                  Si <Code>ssh &lt;host&gt;</Code> por Tailscale tira{" "}
                  <Code>Connection timed out</Code> en el puerto 22 (en vez de conectar o fallar
                  rápido), probar activando el SSH propio de Tailscale en la Pi —{" "}
                  <Code>sudo tailscale set --ssh</Code> — y conectar con{" "}
                  <Code>ssh &lt;host&gt;</Code> (sin usuario, o con <Code>root@</Code> si hace
                  falta). Encontrado real: el SSH &quot;normal&quot; por Tailscale colgaba, el SSH
                  propio de Tailscale conectó de una — probablemente algo del lado de la Pi
                  bloqueando el puerto 22 estándar que el SSH de Tailscale esquiva al no depender
                  del <Code>sshd</Code> del sistema.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>6</HNum>Vincular el dispositivo
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Con red ya conectada, el firmware genera su propio par de claves, pide un
                certificado (<Code>POST /enrollments</Code>) y muestra un código de 6 dígitos en
                la pantalla física — es la única prueba de identidad que hace falta, nadie más
                puede ver ese código. Ingresalo desde el panel:
              </p>
              <ul className="my-3 max-w-[68ch] list-disc space-y-1.5 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>
                  <strong className="text-ink">La empresa misma, desde <Code>/mi-empresa</Code>
                  </strong>{" "}
                  — &quot;Vincular dispositivo&quot;, sin depender de que la plataforma lo haga
                  por ella (requiere que la empresa ya tenga su login propio, ver sección de
                  Accesos en el detalle de la empresa). El tipo de dispositivo (lavadora/secadora/
                  etc.) solo se pregunta si el rubro de la empresa admite más de un tipo — ver{" "}
                  <Code>RUBRO_DEVICE_TIPOS</Code>.
                </li>
                <li>
                  <strong className="text-ink">Un super-admin, desde el detalle de la
                  empresa</strong> (<Code>/companies/{"{id}"}</Code>, paso 2 del flujo de 3 pasos)
                  — mismo mecanismo, para cuando conviene que lo haga la plataforma.
                </li>
              </ul>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Al vincular, la plataforma firma el CSR con la CA propia y el dispositivo retira
                el certificado real en su próximo poll — de ahí en más conecta a MQTT por mTLS de
                verdad, no por el modo manual/simulado.
              </p>
              <Callout kind="why">
                <p>
                  <strong className="text-ink">
                    ¿Se dio de alta con el tipo de dispositivo equivocado?
                  </strong>{" "}
                  No hace falta borrarlo y perder el certificado/historial —{" "}
                  <Code>PATCH /companies/{"{id}"}/devices/{"{device_id}"}</Code> (o el equivalente
                  self-service <Code>PATCH /me/devices/{"{id}"}</Code>) acepta un campo{" "}
                  <Code>tipo</Code> opcional, validado contra el rubro de la empresa igual que al
                  dar de alta uno nuevo.
                </p>
              </Callout>
            </section>

            <footer className="mt-20 border-t border-white/[0.07] pt-6 text-[13px] text-ink-faint">
              Documento generado a partir del estado real del código y de pruebas en vivo contra
              la infraestructura del proyecto, no de la arquitectura planeada en el papel.
            </footer>
          </div>
        </div>
      </AppShell>
    </AuthGuard>
  );
}
