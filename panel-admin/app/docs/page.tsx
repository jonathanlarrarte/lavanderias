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
      { id: "flujo-pago", label: "Del QR al lavado" },
      { id: "recargas", label: "Recargas con Efí Pay" },
      { id: "correos", label: "Correos automáticos" },
      { id: "flujo-enrolamiento", label: "Enrolar una máquina" },
    ],
  },
  {
    group: "Referencia",
    items: [
      { id: "apis", label: "APIs" },
      { id: "infra", label: "Infraestructura" },
      { id: "hardware", label: "Cablear los relés" },
      { id: "instalar-pi", label: "Instalar el agente en la Pi" },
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
              SpinPay es una plataforma multi-empresa para lavanderías compartidas de edificios.
              Cada arrendatario tiene una wallet en la app, la recarga con Efí Pay y paga cada
              lavado o secado escaneando el QR de la máquina; la Raspberry Pi de la máquina
              enciende el relé durante todo el ciclo pagado. Este documento explica los mecanismos
              reales: cómo se autentica cada pieza, cómo hablan entre sí y qué pasa exactamente
              entre el escaneo y la máquina en marcha.
            </p>

            {/* ---------- SERVICIOS ---------- */}
            <section id="servicios" className="scroll-mt-6">
              <SectionTag>01 — el mapa</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Los servicios, y de qué es responsable cada uno
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Son diez piezas independientes que corren en contenedores separados (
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
                    <Td first>app-web</Td>
                    <Td>Next.js (PWA)</Td>
                    <Td>
                      La app de arrendatarios (<Code>spinpay.unyrealsoftapp.com</Code>): registro,
                      wallet, recargas, escáner de QR, pago de ciclos, ciclo en curso y perfil. Se
                      instala en el celular como una app.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>checkout-web</Td>
                    <Td>Next.js</Td>
                    <Td>
                      Checkout público heredado (pago directo por sesión con Efí Pay, sin login).
                      Las lavanderías usan la wallet de app-web; se mantiene para integraciones por
                      API key.
                    </Td>
                  </tr>
                  <tr>
                    <Td first>spinpay-agent</Td>
                    <Td>Python, en la Raspberry Pi</Td>
                    <Td>
                      El firmware (repo <Code>agent-lavanderias</Code>): controla 1 o 2 máquinas,
                      un relé por máquina sostenido durante el ciclo y un solo QR que abre la
                      app (ahí se elige lavar o secar).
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
                      Tareas de fondo: envía los correos (Resend) desde la bandeja{" "}
                      <Code>email_outbox</Code> cada 10 s, avisa los ciclos terminados y concilia
                      cada 30 s con Efí Pay las recargas y sesiones pendientes.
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

                  <NodeBox x={16} y={30} w={150} h={60} title="spinpay-agent" sub="en la Raspberry Pi" variant="accent" />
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
                    spinpay-agent · enrolamiento
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    <Code>GET /enrollments/{"{id}"}</Code> mientras espera que un admin lo
                    vincule — el push por MQTT llega solo si el device ya tiene identidad.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">
                    payments-worker · cada 30s
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Concilia con Efí Pay las recargas de wallet pendientes. Es lo que acredita el
                    saldo aunque el usuario cierre la app y aunque el webhook no llegue.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">
                    app-web · cada 2,5s
                  </h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Al volver de la pasarela, <Code>GET /app/wallet/recargas/{"{id}"}</Code>{" "}
                    pregunta el estado (y api-core consulta a Efí) hasta 3 minutos.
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
                Del QR escaneado a la máquina lavando
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                El pago de un ciclo no pasa por la pasarela: se descuenta de la wallet del
                arrendatario, que ya tiene saldo recargado. Por eso es instantáneo.
              </p>

              <Figure caption="Todo el camino tarda menos de un segundo: el débito y la sesión se guardan en la misma transacción y el aviso a la Pi sale recién después del commit.">
                <svg
                  viewBox="0 0 720 470"
                  role="img"
                  aria-label="Diagrama: la pantalla de la Pi muestra el QR, el arrendatario lo escanea con la app, elige un ciclo, api-core descuenta la wallet y crea la sesión pagada, publica por Redis y MQTT, y la Pi enciende el relé de esa máquina durante los minutos del ciclo."
                  className="w-full"
                >
                  <defs>
                    <marker id="arrow3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M0,0 L10,5 L0,10 z" fill="rgba(236,234,252,0.45)" />
                    </marker>
                  </defs>
                  <NodeBox x={20} y={10} w={250} h={46} title="Pantalla de la Pi: QR de la máquina" variant="cyan" />
                  <line x1="145" y1="56" x2="145" y2="90" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="290" y="76" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>{"/m/{device_id}"}</text>
                  <NodeBox x={20} y={90} w={250} h={46} title="app-web: elige el ciclo" variant="accent" />
                  <line x1="145" y1="136" x2="145" y2="170" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="330" y="156" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>{"POST /app/maquinas/{ref}/iniciar"}</text>
                  <NodeBox x={20} y={170} w={250} h={46} title="api-core: lock máquina + lock saldo" variant="accent" />
                  <line x1="145" y1="216" x2="145" y2="250" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="320" y="236" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>débito + sesión pagada + commit</text>
                  <NodeBox x={20} y={250} w={250} h={46} title="Redis → mqtt-bridge → EMQX" />
                  <line x1="145" y1="296" x2="145" y2="330" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="320" y="316" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>{"sessions/{id} — mTLS"}</text>
                  <NodeBox x={20} y={330} w={250} h={46} title="spinpay-agent: relé del canal ON" variant="cyan" />
                  <line x1="145" y1="376" x2="145" y2="410" stroke="rgba(236,234,252,0.45)" markerEnd="url(#arrow3)" />
                  <text x="320" y="396" textAnchor="middle" fontSize="10.5" fill="rgba(236,234,252,0.55)" style={mono}>los minutos del plan</text>
                  <NodeBox x={20} y={410} w={250} h={46} title="Relé OFF → estado idle" variant="cyan" />
                  <NodeBox x={420} y={170} w={270} h={46} title="Correo uso_comprobante" sub="si el usuario pidió recibos" />
                  <NodeBox x={420} y={410} w={270} h={46} title="Correo ciclo_terminado" sub="payments-worker, si avisar_fin_ciclo" />
                </svg>
              </Figure>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>1</HNum>El QR es fijo por máquina
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                La pantalla muestra siempre <Code>{"https://spinpay.unyrealsoftapp.com/m/{device_id}"}</Code>.
                No hay sesión previa ni QR efímero: el arrendatario abre la app, ve la máquina, su
                saldo y los ciclos (los que no le alcanzan aparecen deshabilitados). También puede
                escribir el código impreso (<Code>LV-0001</Code>, <Code>SC-0002</Code>).
              </p>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>2</HNum>Débito atómico
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                <Code>{"POST /app/maquinas/{ref}/iniciar"}</Code> bloquea la fila de la máquina
                (dos vecinos tocando &quot;Pagar&quot; a la vez se serializan) y la del saldo del
                usuario (<Code>SELECT … FOR UPDATE</Code>), valida disponibilidad y saldo,
                descuenta, guarda el movimiento y crea la sesión <Code>pagado</Code>, todo en una
                transacción. Errores posibles: <Code>saldo_insuficiente</Code> y{" "}
                <Code>no_disponible</Code> (409).
              </p>
              <Callout kind="real">
                <p>
                  <strong className="text-ink">Encontrado real:</strong> el lock de saldo devolvía
                  el objeto que la autenticación ya había cargado en la sesión de SQLAlchemy, con
                  el saldo de antes del lock, y dos pagos simultáneos con saldo para uno pasaban
                  los dos. Se corrigió con <Code>populate_existing=True</Code> en los tres locks
                  (saldo, recarga y máquina); el E2E de concurrencia lo verifica en cada corrida.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>3</HNum>La máquina arranca
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Recién después del commit, api-core publica{" "}
                <Code>{'{"estado":"pagado","valor":45,…}'}</Code> en{" "}
                <Code>{"sessions/{id}"}</Code>. El agente enciende el relé de ese canal y lo
                mantiene encendido <Code>valor</Code> minutos: el relé es el interruptor de marcha
                de la máquina, no un pulso de crédito. Publica <Code>active</Code> mientras dura y{" "}
                <Code>idle</Code> al terminar. La app muestra la cuenta regresiva y, al final,
                &quot;Tu ropa está lista&quot;; el botón &quot;Ya abrí la puerta&quot; cierra la
                sesión (<Code>{"POST /app/ciclos/{id}/retirar"}</Code>).
              </p>
              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">No reiniciar el agente con un ciclo en curso</strong>{" "}
                  (deploys, <Code>git pull</Code>, <Code>systemctl restart</Code>): el relé se
                  apaga y la máquina se detiene. Si pasa igual (corte de luz), al volver el agente
                  publica la telemetría <Code>ciclo_interrumpido</Code> con la sesión y los minutos
                  que faltaban, para que el admin devuelva el saldo con un ajuste desde{" "}
                  <Code>/usuarios</Code>.
                </p>
              </Callout>
            </section>

            {/* ---------- RECARGAS ---------- */}
            <section id="recargas" className="mt-16 scroll-mt-6">
              <SectionTag>07 — flujo completo</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Recargas de wallet con Efí Pay
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Cada empresa cobra con <strong className="text-ink">su propia</strong> cuenta de
                Efí Pay: las credenciales se cargan en el detalle de la empresa (sección Efí Pay) y
                se guardan cifradas.
              </p>
              <ol className="my-3 max-w-[64ch] list-decimal space-y-2 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>
                  En la app, Wallet → Recargar (mínimo $5.000, máximo $2.000.000).{" "}
                  <Code>POST /app/wallet/recargas</Code> crea la recarga <Code>pendiente</Code> y
                  un pago redirect en Efí; la app lleva al usuario a la pasarela (PSE, tarjeta,
                  Nequi).
                </li>
                <li>
                  Al volver, la app consulta el estado cada 2,5 s. Si el usuario cierra la app, el
                  payments-worker concilia cada 30 s. Las dos vías terminan en{" "}
                  <Code>acreditar_recarga()</Code>, idempotente: el saldo se acredita una sola vez.
                </li>
                <li>
                  El webhook (<Code>POST /webhooks/efipay</Code>) se envía en cada pago y se
                  verifica por firma, pero no es indispensable: a la fecha Efí nunca lo ha llamado.
                </li>
              </ol>
              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">Credenciales:</strong> Efí entrega un token con
                  formato <Code>número|clave</Code>. Se pega completo en{" "}
                  <strong className="text-ink">Client Secret</strong>; además hacen falta el
                  Client ID y el <strong className="text-ink">Office ID</strong> (la sede; en
                  cuentas nuevas suele ser una sola, &quot;Principal&quot;). Sin los tres la
                  empresa figura &quot;Sin cargar&quot; y, en ambiente <Code>prueba</Code>, las
                  recargas se <strong className="text-ink">simulan</strong> (saldo gratis,
                  método &quot;Simulada (prueba)&quot;). En <Code>produccion</Code> sin
                  credenciales, la recarga responde 503.
                </p>
              </Callout>
              <Callout kind="why">
                <p>
                  <strong className="text-ink">El admin también puede cargar saldo:</strong>{" "}
                  desde <Code>/usuarios</Code>, &quot;Ajustar saldo&quot; (positivo o negativo, con
                  motivo). Queda como movimiento <Code>ajuste</Code> y el usuario recibe el correo{" "}
                  <Code>saldo_ajustado</Code>.
                </p>
              </Callout>
            </section>

            {/* ---------- CORREOS ---------- */}
            <section id="correos" className="mt-16 scroll-mt-6">
              <SectionTag>08 — flujo completo</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Correos automáticos (Resend)
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Los correos se encolan en <Code>email_outbox</Code> dentro de la misma
                transacción del evento (si el evento se revierte, el correo no existe) y el
                payments-worker los envía cada 10 s con reintentos y{" "}
                <Code>Idempotency-Key</Code> (nunca se envía dos veces).
              </p>
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Correo</Th>
                    <Th>Cuándo</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr><Td first>registro_recibido / registro_nuevo_admin</Td><Td>Un arrendatario se registra (al usuario y al admin de la empresa).</Td></tr>
                  <tr><Td first>registro_aprobado / registro_rechazado</Td><Td>El admin aprueba o rechaza la cuenta.</Td></tr>
                  <tr><Td first>bienvenida</Td><Td>El admin crea el usuario a mano: enlace para elegir contraseña (3 días).</Td></tr>
                  <tr><Td first>restablecer</Td><Td>&quot;Olvidé mi contraseña&quot; (enlace de 1 hora, un solo uso).</Td></tr>
                  <tr><Td first>recarga_acreditada / uso_comprobante</Td><Td>Recibos; solo si el usuario activó &quot;Recibos por correo&quot;.</Td></tr>
                  <tr><Td first>saldo_ajustado</Td><Td>Ajuste manual del admin (siempre).</Td></tr>
                  <tr><Td first>ciclo_terminado</Td><Td>Termina el tiempo del ciclo; si el usuario tiene &quot;Aviso de fin de ciclo&quot;.</Td></tr>
                </tbody>
              </TableWrap>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Los GIF animados salen de <Code>infra/email-assets/generar.py</Code> y se sirven
                en <Code>/email/v1/</Code> del dominio de la API. Estados de cada envío:{" "}
                <Code>pendiente</Code>, <Code>enviado</Code>, <Code>omitido</Code> (por
                preferencia del usuario) y <Code>fallido</Code> (tras 8 intentos).
              </p>
            </section>

            {/* ---------- ENROLAMIENTO ---------- */}
            <section id="flujo-enrolamiento" className="mt-16 scroll-mt-6">
              <SectionTag>09 — flujo completo</SectionTag>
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
                  El agente genera su propio par de claves{" "}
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
              <Callout kind="why">
                <p>
                  <strong className="text-ink">Dos máquinas en una Pi = un solo enrolamiento.</strong>{" "}
                  La Pi se vincula una vez (un código) y queda como la máquina del canal 1. La
                  segunda se agrega con el botón <Code>+</Code> de la tarjeta del dispositivo{" "}
                  (<Code>{"POST /me/devices/{id}/segunda-maquina"}</Code> o{" "}
                  <Code>{"POST /companies/{id}/devices/{device_id}/segunda-maquina"}</Code>): es
                  un dispositivo normal (su QR, sus ciclos, su licencia) con{" "}
                  <Code>principal_id</Code> = la Pi y <Code>canal = 2</Code>. mqtt-bridge enruta sus
                  sesiones y comandos al tópico de la Pi con <Code>&quot;canal&quot;: 2</Code>, y un
                  solo heartbeat mantiene en línea a las dos. Cada vez que se agrega, borra o
                  reclasifica una máquina, la Pi recibe el comando <Code>config</Code> con la lista
                  completa y redibuja la pantalla sin reiniciar. El payload se arma antes del
                  commit: el bypass de RLS es local a la transacción.
                </p>
              </Callout>
            </section>

            {/* ---------- APIS ---------- */}
            <section id="apis" className="mt-16 scroll-mt-6">
              <SectionTag>10 — referencia</SectionTag>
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
                <HNum>§</HNum>Admin de empresa — usuarios y wallet (JWT)
              </h3>
              <Card>
                <Endpoint method="get" path="/me/end-users" />
                <Endpoint method="post" path="/me/end-users" />
                <Endpoint method="post" path="/me/end-users/{id}/aprobar" />
                <Endpoint method="post" path="/me/end-users/{id}/ajustes" />
                <Endpoint method="get" path="/me/reportes/movimientos" />
                <Endpoint method="get" path="/me/reportes/usuarios" />
              </Card>

              <h3 className="mt-8 mb-2.5 font-display text-[16px] font-semibold">
                <HNum>§</HNum>App de arrendatarios — token propio de la app
              </h3>
              <Card>
                <Endpoint method="post" path="/app/registro" />
                <Endpoint method="post" path="/app/login" />
                <Endpoint method="post" path="/app/password/olvido" />
                <Endpoint method="post" path="/app/password/restablecer" />
                <Endpoint method="get" path="/app/me" />
                <Endpoint method="patch" path="/app/me" />
                <Endpoint method="get" path="/app/wallet" />
                <Endpoint method="post" path="/app/wallet/recargas" />
                <Endpoint method="get" path="/app/wallet/recargas/{id}" />
                <Endpoint method="get" path="/app/maquinas" />
                <Endpoint method="get" path="/app/maquinas/{ref}" />
                <Endpoint method="post" path="/app/maquinas/{ref}/iniciar" />
                <Endpoint method="get" path="/app/ciclos/activo" />
                <Endpoint method="post" path="/app/ciclos/{id}/retirar" />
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
              <SectionTag>11 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Infraestructura — cómo está desplegado hoy
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Todo corre en un único VPS vía <Code>docker-compose</Code>, detrás de nginx con
                el certificado de origen de Cloudflare. Los servicios web solo escuchan en
                127.0.0.1; lo único expuesto directo es nginx (80/443) y el MQTT con mTLS.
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
                  <tr><Td first>api-core</Td><Td>spinpay-api.unyrealsoftapp.com</Td><Td>Cloudflare → nginx → api-core:8000 (también sirve /email/v1/)</Td></tr>
                  <tr><Td first>panel-admin</Td><Td>spinpay-admin.unyrealsoftapp.com</Td><Td>Cloudflare → nginx → :3000 (esta consola)</Td></tr>
                  <tr><Td first>app-web</Td><Td>spinpay.unyrealsoftapp.com</Td><Td>Cloudflare → nginx → :3002 (app de arrendatarios; cámara permitida)</Td></tr>
                  <tr><Td first>checkout-web</Td><Td>spinpay-pay.unyrealsoftapp.com</Td><Td>Cloudflare → nginx → :3001</Td></tr>
                  <tr><Td first>EMQX (mTLS)</Td><Td>spinpay-mqtt.unyrealsoftapp.com:8883</Td><Td>Directo, sin proxy de Cloudflare (DNS-only): el mTLS necesita TCP de punta a punta</Td></tr>
                  <tr><Td first>Postgres / Redis</Td><Td>—</Td><Td>Solo la red interna de Docker</Td></tr>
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
              <SectionTag>12 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Cablear los relés
              </h2>
              <p className="my-4 max-w-[68ch] text-[15px] text-ink-dim">
                Una Pi controla 1 o 2 máquinas. La pantalla es un HAT que tapa físicamente los
                pines 1 a 26, así que los relés van en el bloque libre 27–40 (salvo el 5V). No hay
                botones físicos: la máquina se elige en la app.
              </p>

              <TableWrap>
                <thead>
                  <tr>
                    <Th>Función</Th>
                    <Th>Pin físico</Th>
                    <Th>GPIO</Th>
                  </tr>
                </thead>
                <tbody>
                  <tr><Td first>Relé VCC (5V, ambos canales)</Td><Td>2 o 4</Td><Td>— (cable soldado antes de montar la pantalla)</Td></tr>
                  <tr><Td first>Relé GND</Td><Td>34</Td><Td>—</Td></tr>
                  <tr><Td first>Relé canal 1 (IN1)</Td><Td>37</Td><Td>GPIO26</Td></tr>
                  <tr><Td first>Relé canal 2 (IN2)</Td><Td>31</Td><Td>GPIO6</Td></tr>
                </tbody>
              </TableWrap>

              <div className="my-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">Relé</h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Encendido <strong className="text-ink">todo el ciclo</strong> (ej. 45 min) y
                    apagado al terminar. Polaridad normal, validada con el módulo real. Al
                    arrancar o reiniciar, siempre queda apagado.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">Un QR</h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    La pantalla muestra un solo QR por Pi. Al escanearlo, la app pregunta
                    &quot;¿Lavar o secar?&quot; y muestra los ciclos de la elegida.
                  </p>
                </Card>
                <Card>
                  <h4 className="mb-1.5 font-display text-[14px] font-semibold text-accent">1 máquina</h4>
                  <p className="m-0 text-[13.6px] text-ink-dim">
                    Solo relé en el canal 1 (pin 37). La app va directo a los ciclos, sin
                    preguntar lavar o secar.
                  </p>
                </Card>
              </div>

              <Callout kind="why">
                <p>
                  <strong className="text-ink">¿Qué relé se enciende al pagar?</strong> Siempre
                  el de la máquina que el vecino eligió en la app: cada canal es un dispositivo
                  distinto (sus ciclos, su licencia) y el pago se enruta al tópico de la Pi con
                  su <Code>canal</Code>. La pantalla mantiene el QR visible y abajo muestra el
                  estado de cada máquina (Libre / 23 min), para que se pueda pagar una mientras la
                  otra está en uso.
                </p>
              </Callout>
              <Callout kind="gotcha">
                <p>
                  <strong className="text-ink">Lo que tapa la pantalla no es lo mismo que lo que
                  usa.</strong> Eléctricamente solo ocupa 13 (RST), 15 (DC), 19/21/23 (SPI) y 24
                  (CS), pero la placa cubre del 1 al 26 sin pines pasantes. Por eso nada del
                  agente va en ese rango.
                </p>
              </Callout>
            </section>

            <section id="instalar-pi" className="mt-16 scroll-mt-6">
              <SectionTag>13 — referencia</SectionTag>
              <h2 className="font-display text-[24px] font-semibold tracking-[-0.01em]">
                Instalar el agente en la Raspberry Pi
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
              <Pre>{`ssh root@<ip-de-la-pi>

apt-get install -y git
git clone -b spinpay https://github.com/jonathanlarrarte/agent-lavanderias.git /opt/spinpay-agent
cd /opt/spinpay-agent
./scripts/limpiar-agente-viejo.sh             # solo si tenía el agente anterior
./scripts/bootstrap-pi.sh --aligerar`}</Pre>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                El instalador pone <Code>uv</Code> + Python 3.12 (aislado del Python del
                sistema), habilita SPI, instala solo las dependencias necesarias, escribe{" "}
                <Code>.env</Code> con los dominios de SpinPay y deja el servicio{" "}
                <Code>spinpay-agent</Code> arrancando solo en cada boot. Opciones:
              </p>
              <ul className="my-3 max-w-[64ch] list-disc space-y-1.5 pl-5 text-[15px] text-ink-dim marker:text-ink-faint">
                <li>
                  <Code>--aligerar</Code>: desactiva lo que no se usa (bluetooth, impresoras,
                  tareas apt diarias) y limita los logs a 30 MB, para dejar CPU y SD
                  tranquilas.
                </li>
                <li><Code>--sin-portal</Code>: no instala el portal de WiFi. Por defecto se instala (ver paso 4); solo corre al arrancar, no consume CPU después.</li>
              </ul>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                <Code>limpiar-agente-viejo.sh</Code> muestra qué servicios y carpetas del agente
                anterior va a quitar y pide confirmación. No hace falta formatear la SD.
              </p>
              <Callout kind="real">
                <p>
                  <strong className="text-ink">Consumo:</strong> la pantalla se redibuja solo
                  cuando algo cambia (y cada 15 s durante un ciclo). La versión anterior redibujaba
                  2,5 veces por segundo y regeneraba el QR en cada cuadro. En reposo, el agente
                  solo manda un latido MQTT cada 30 s por máquina.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>3</HNum>Cablear la pantalla y los relés
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Ver{" "}
                <a href="#hardware" className="text-accent hover:underline">
                  Cablear los relés
                </a>
                : relé 1 en el pin 37, relé 2 en el 31.
              </p>

                            <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>4</HNum>WiFi (solo si no vino precargado en el paso 1)
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Si al prender no encuentra ninguna red conocida en 45 segundos, levanta solo un
                hotspot propio <Code>SpinPay-Setup-XXXX</Code> (contraseña <Code>spinpay1234</Code>,
                ver <Code>app/wifi_portal/__main__.py</Code>) y lo muestra en su
                pantalla — con la IP real (normalmente <Code>10.42.0.1</Code>, el default de
                NetworkManager para hotspots &quot;shared&quot;, pero la pantalla siempre muestra
                la real, nunca asumirla fija). Conectate a ese hotspot desde el celular, abrí la IP
                que diga la pantalla, elegí la red del local de la lista (o escribila a mano) y
                poné la contraseña.
              </p>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Si nadie usa el hotspot en 5 minutos, lo apaga, vuelve a probar las redes
                conocidas y, si siguen sin aparecer, lo prende de nuevo. Así, si se va la luz y el
                router tarda más que la Pi en volver, la Pi no se queda atascada en modo
                configuración. Si el WiFi conecta pero no hay internet, no se prende el hotspot
                (no ayudaría): la pantalla muestra &quot;Sin conexión&quot;, los ciclos en curso
                siguen hasta terminar y el agente se reconecta solo cuando vuelve internet. Pagar
                sí necesita internet (la wallet vive en el servidor).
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
                  <Code>sudo journalctl -u spinpay-wifi -b | grep conexion_real_fallo</Code>.
                </p>
              </Callout>

              <h3 className="mt-9 mb-2.5 font-display text-[18px] font-semibold">
                <HNum>5</HNum>Administración remota con Tailscale
              </h3>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Un dispositivo instalado en el local de un cliente no tiene IP pública ni puerto
                abierto — sin esto, entrar por SSH requiere estar en la misma red física.{" "}
                Es opcional (consume poco, pero es un servicio más). Si ya está instalado en la
                Pi, el instalador no lo toca. Paso a paso:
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
              <Pre>{`sudo tailscale up --hostname=spinpay-<algo>`}</Pre>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Imprime un link de login — abrilo una sola vez desde cualquier dispositivo
                logueado en la misma cuenta de Tailscale que se vaya a usar para administrar esto
                (celular, notebook, lo que sea). <Code>--hostname</Code> es el nombre con el que
                va a aparecer en el tailnet — usar algo que identifique el dispositivo (ej.{" "}
                <Code>spinpay-torre-1</Code>), no el default genérico.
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
              <Pre>{`ssh root@spinpay-<algo>`}</Pre>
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
                  — &quot;Vincular dispositivo&quot;: código, tipo (lavadora o secadora) y nombre
                  (ej. &quot;Lavadora Torre 1&quot;; es lo que ve el vecino en la app y en la
                  pantalla).
                </li>
                <li>
                  <strong className="text-ink">Un super-admin, desde el detalle de la
                  empresa</strong> (<Code>/companies/{"{id}"}</Code>) — mismo mecanismo.
                </li>
              </ul>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                Si la Pi controla también una secadora (o una segunda lavadora), se pulsa el{" "}
                <Code>+</Code> de la tarjeta del dispositivo y se elige tipo y nombre: no hay
                segundo código. La pantalla sigue con un solo QR y abajo muestra el estado de las dos;
                al escanearlo, la app pregunta &quot;¿Lavar o secar?&quot;. Después, cargar
                los planes (ciclos) de cada máquina: nombre, descripción, minutos y precio
                (ej. lavado 30 min, lavado 60 min, secado 15 min). El vecino elige uno y la wallet
                descuenta ese precio; el relé de esa máquina queda encendido los minutos del
                ciclo. La configuración de pulso (<Code>pulso_ms</Code>) ya no se muestra: el
                firmware nuevo mantiene el relé durante todo el ciclo.
              </p>
              <p className="my-3 max-w-[68ch] text-[15px] text-ink-dim">
                <strong className="text-ink">Cómo se inicia un ciclo</strong> (Mi empresa →
                &quot;Cómo se inicia un ciclo en la app&quot;): escaneando el QR o escribiendo el
                código (activo por defecto) y/o tocando la máquina en la lista de la app. Siempre
                queda al menos una activa (la DB lo exige: <Code>ck_companies_inicio_ciclo</Code>) y
                el servidor rechaza con 403 <Code>origen_no_permitido</Code> el origen apagado, sin
                cobrar. Antes de cobrar, la app siempre pide confirmar &quot;¿Ya metiste la
                ropa?&quot;.
              </p>
              <Callout kind="why">
                <p>
                  <strong className="text-ink">¿Se vinculó con el tipo equivocado?</strong> No hace
                  falta borrarla: <Code>{"PATCH /companies/{id}/devices/{device_id}"}</Code> (o{" "}
                  <Code>{"PATCH /me/devices/{id}"}</Code>) acepta <Code>tipo</Code>, y la Pi
                  actualiza el ícono de la pantalla al instante. Para volver a enrolar la Pi:{" "}
                  <Code>systemctl stop spinpay-agent && rm -f
                  /var/lib/spinpay-agent/identity.json && systemctl start spinpay-agent</Code>; la
                  segunda máquina se quita o agrega desde el panel.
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
