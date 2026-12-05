"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { api } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import type { DeviceEstado } from "@/lib/types";

const ESTADO_BAR: Record<DeviceEstado, { label: string; cls: string }> = {
  active: { label: "Activo", cls: "ok" },
  idle: { label: "En espera", cls: "" },
  offline: { label: "Offline", cls: "o" },
  maintenance: { label: "Mantenimiento", cls: "w" },
  suspendido: { label: "Suspendido", cls: "e" },
};

function DashboardContent() {
  const companiesQuery = useQuery({ queryKey: ["companies"], queryFn: api.listCompanies });
  const devicesQuery = useQuery({
    queryKey: ["admin", "devices"],
    queryFn: api.listAllDevices,
    refetchInterval: 15_000,
  });

  const companies = companiesQuery.data ?? [];
  const devices = devicesQuery.data ?? [];

  const online = devices.filter((d) => d.estado === "active" || d.estado === "idle").length;
  const necesitanAtencion = devices.filter(
    (d) => d.estado === "offline" || d.estado === "suspendido" || d.estado === "maintenance"
  ).length;

  const porEstado = devices.reduce<Record<string, number>>((acc, d) => {
    acc[d.estado] = (acc[d.estado] ?? 0) + 1;
    return acc;
  }, {});
  const maxEstado = Math.max(1, ...Object.values(porEstado));

  const empresasSinDispositivos = companies.filter(
    (c) => !devices.some((d) => d.empresa_id === c.id)
  );

  const offlineOrdenados = [...devices]
    .filter((d) => d.estado === "offline")
    .sort((a, b) => {
      const ta = a.ultimo_heartbeat_at ? new Date(a.ultimo_heartbeat_at).getTime() : 0;
      const tb = b.ultimo_heartbeat_at ? new Date(b.ultimo_heartbeat_at).getTime() : 0;
      return ta - tb;
    })
    .slice(0, 4);

  const alertCount = offlineOrdenados.length + empresasSinDispositivos.length;

  return (
    <AdmShell>
      <header className="ph">
        <div>
          <h1 className="ph-t">Dashboard</h1>
          <p className="ph-s">Estado general de la plataforma.</p>
        </div>
      </header>

      <section className="kpis" aria-label="Indicadores">
        <div className="kpi">
          <div className="kpi-l">Empresas</div>
          <div className="kpi-v">{companies.length}</div>
          <div className="kpi-h">{empresasSinDispositivos.length} sin dispositivos todavía</div>
        </div>
        <div className="kpi">
          <div className="kpi-l">Dispositivos en línea</div>
          <div className="kpi-v">
            {online} <span className="muted" style={{ fontSize: 18, fontWeight: 500 }}>/ {devices.length}</span>
          </div>
        </div>
        <div className={`kpi${necesitanAtencion > 0 ? " attn" : ""}`}>
          <div className="kpi-l">Necesitan atención</div>
          <div className="kpi-v">{necesitanAtencion}</div>
          <div className="kpi-h">offline, suspendidos o en mantenimiento</div>
        </div>
        <div className="kpi">
          <div className="kpi-l">Ingresos de la plataforma</div>
          <div className="kpi-v">—</div>
          <div className="kpi-h">Se activa con la facturación real.</div>
        </div>
      </section>

      <div className="cols">
        <section className="card" style={{ flex: "1 1 380px" }}>
          <div className="card-h">
            <div>
              <h2 className="card-t" style={{ fontSize: 17 }}>
                Dispositivos por estado
              </h2>
              <div className="card-s">{devices.length} dispositivos en total</div>
            </div>
          </div>
          {devices.length === 0 ? (
            <p className="muted small">Todavía no hay dispositivos creados.</p>
          ) : (
            <div className="vbars" role="img" aria-label="Dispositivos por estado">
              {(Object.keys(ESTADO_BAR) as DeviceEstado[]).map((estado) => {
                const count = porEstado[estado] ?? 0;
                const { label, cls } = ESTADO_BAR[estado];
                return (
                  <div key={estado} className={`vb ${cls}`}>
                    <b>{count}</b>
                    <i style={{ height: `${Math.max(4, Math.round((count / maxEstado) * 150))}px` }} />
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card" style={{ flex: "1 1 380px" }}>
          <div className="card-h">
            <div>
              <h2 className="card-t" style={{ fontSize: 17 }}>
                Alertas
              </h2>
              <div className="card-s">Lo más antiguo primero</div>
            </div>
            {alertCount > 0 && <span className="bd bd-w">{alertCount} pendientes</span>}
          </div>
          {alertCount === 0 ? (
            <p className="muted small">Nada que revisar por ahora.</p>
          ) : (
            <ul>
              {offlineOrdenados.map((d) => (
                <li key={d.id} className="li">
                  <span className="dot dot-e" />
                  <div className="grow">
                    <div className="strong">{d.ubicacion ?? d.tipo}</div>
                    <div className="small muted">
                      {d.empresa_nombre} · offline hace {formatRelative(d.ultimo_heartbeat_at)}
                    </div>
                  </div>
                  <Link href={`/companies/${d.empresa_id}`} className="btn btn-g">
                    Ver empresa
                  </Link>
                </li>
              ))}
              {empresasSinDispositivos.map((c) => (
                <li key={c.id} className="li">
                  <span className="dot dot-w" />
                  <div className="grow">
                    <div className="strong">{c.nombre}</div>
                    <div className="small muted">Empresa sin ningún dispositivo</div>
                  </div>
                  <Link href={`/companies/${c.id}`} className="btn btn-g">
                    Ver empresa
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-h">
          <div>
            <h2 className="card-t" style={{ fontSize: 17 }}>
              Transacciones recientes
            </h2>
          </div>
        </div>
        <div className="empty">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7h18M3 12h18M3 17h10" />
          </svg>
          <div className="strong" style={{ color: "var(--text)" }}>
            Todavía no hay transacciones para mostrar
          </div>
          <div>
            payments-worker ya confirma pagos reales de Efí Pay — esta vista todavía no tiene un
            endpoint cross-empresa para listarlas acá; mientras tanto, el detalle de ingresos por
            empresa/dispositivo ya está real en el detalle de cada empresa y en Mi empresa.
          </div>
        </div>
      </section>
    </AdmShell>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard roles={["super_admin"]}>
      <DashboardContent />
    </AuthGuard>
  );
}
