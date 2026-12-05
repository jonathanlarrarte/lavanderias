"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { api } from "@/lib/api";
import { DEVICE_ESTADO_BADGE, DEVICE_ESTADO_LABELS, DEVICE_TIPO_LABELS, formatRelative, isDeviceOnline } from "@/lib/format";
import type { DeviceEstado, DeviceWithCompany } from "@/lib/types";

// Qué empresas están DESPLEGADAS (no colapsadas) — invertido a propósito:
// el default es colapsado (menos espacio, más fácil de escanear con
// muchas empresas), así que solo hace falta recordar las excepciones. Se
// persiste en localStorage para que sobreviva un F5.
const EXPANDED_STORAGE_KEY = "qr-pagos:devices:empresas-desplegadas";

function loadExpandedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function saveExpandedIds(ids: Set<string>) {
  try {
    window.localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // localStorage puede fallar (modo privado, cuota) — no es crítico, la
    // preferencia simplemente no persiste esa vez.
  }
}

const FILTERS: { key: DeviceEstado | "todos"; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "active", label: "Activo" },
  { key: "idle", label: "En espera" },
  { key: "offline", label: "Offline" },
  { key: "maintenance", label: "Mantenimiento" },
  { key: "suspendido", label: "Suspendido" },
];

function DeviceGroup({
  empresaId,
  empresaNombre,
  devices,
  expanded,
  onToggle,
}: {
  empresaId: string;
  empresaNombre: string;
  devices: DeviceWithCompany[];
  expanded: boolean;
  onToggle: React.ReactEventHandler<HTMLDetailsElement>;
}) {
  const online = devices.filter((d) => isDeviceOnline(d.ultimo_heartbeat_at)).length;
  const ratioOk = online === devices.length;

  return (
    <details
      className="card"
      style={{ padding: 0, overflow: "hidden" }}
      open={expanded}
      onToggle={onToggle}
    >
      <summary
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          minHeight: 64,
          padding: "0 20px",
          cursor: "pointer",
          listStyle: "none",
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ color: "var(--muted)", transform: expanded ? "none" : "rotate(-90deg)" }}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
        <span className="strong" style={{ fontSize: 16 }}>
          {empresaNombre}
        </span>
        <span className={`bd ${ratioOk ? "bd-ok" : online === 0 ? "bd-e" : "bd-w"}`}>
          {online} / {devices.length} en línea
        </span>
        <Link href={`/companies/${empresaId}`} className="btn btn-g" style={{ marginLeft: "auto" }} onClick={(e) => e.stopPropagation()}>
          Ver empresa
        </Link>
      </summary>

      <div className="tw" style={{ borderTop: "1px solid var(--line)" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>ID</th>
              <th>Tipo</th>
              <th>Ubicación</th>
              <th>Conexión</th>
              <th>Estado</th>
              <th>Último heartbeat</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => {
              const online = isDeviceOnline(d.ultimo_heartbeat_at);
              return (
                <tr key={d.id}>
                  <td className="mono">{d.id.slice(0, 8)}</td>
                  <td>{DEVICE_TIPO_LABELS[d.tipo]}</td>
                  <td>{d.ubicacion ?? "—"}</td>
                  <td>
                    <span className={`conn ${online ? "ok" : ""}`}>
                      <span className={`dot ${online ? "dot-ok" : ""}`} />
                      {online ? "Conectado" : "Desconectado"}
                    </span>
                  </td>
                  <td>
                    <span className={`bd ${DEVICE_ESTADO_BADGE[d.estado]}`}>
                      {DEVICE_ESTADO_LABELS[d.estado]}
                    </span>
                  </td>
                  <td className="muted">{formatRelative(d.ultimo_heartbeat_at)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function DevicesContent() {
  const devicesQuery = useQuery({
    queryKey: ["admin", "devices"],
    queryFn: api.listAllDevices,
    refetchInterval: 15_000,
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DeviceEstado | "todos">("todos");
  const [empresaFilter, setEmpresaFilter] = useState<string>("todas");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Cargado recién en el efecto (no en el useState inicial) para que el
  // primer render en el servidor y en el cliente coincidan.
  useEffect(() => {
    setExpanded(loadExpandedIds());
  }, []);

  const devices: DeviceWithCompany[] = useMemo(() => devicesQuery.data ?? [], [devicesQuery.data]);
  const porEstadoTotal = useMemo(() => {
    const acc: Record<string, number> = {};
    for (const d of devices) acc[d.estado] = (acc[d.estado] ?? 0) + 1;
    return acc;
  }, [devices]);

  const empresas = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of devices) map.set(d.empresa_id, d.empresa_nombre);
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [devices]);

  const filtrados = useMemo(() => {
    const term = search.toLowerCase();
    return devices
      .filter((d) => filter === "todos" || d.estado === filter)
      .filter((d) => empresaFilter === "todas" || d.empresa_id === empresaFilter)
      .filter(
        (d) =>
          !term ||
          d.id.toLowerCase().includes(term) ||
          d.empresa_nombre.toLowerCase().includes(term) ||
          (d.ubicacion ?? "").toLowerCase().includes(term)
      );
  }, [devices, search, filter, empresaFilter]);

  const grupos = useMemo(() => {
    const porEmpresa = new Map<string, { nombre: string; devices: DeviceWithCompany[] }>();
    for (const d of filtrados) {
      const g = porEmpresa.get(d.empresa_id);
      if (g) g.devices.push(d);
      else porEmpresa.set(d.empresa_id, { nombre: d.empresa_nombre, devices: [d] });
    }
    return [...porEmpresa.entries()]
      .map(([empresaId, g]) => ({ empresaId, ...g }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [filtrados]);

  function toggleGrupo(empresaId: string, isOpen: boolean) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (isOpen) next.add(empresaId);
      else next.delete(empresaId);
      saveExpandedIds(next);
      return next;
    });
  }

  return (
    <AdmShell>
      <header className="ph">
        <div>
          <h1 className="ph-t">Dispositivos</h1>
          <p className="ph-s">Todos los dispositivos de todas las empresas.</p>
        </div>
      </header>

      <section className="card" aria-label="Filtros" style={{ padding: "16px 20px" }}>
        <div className="row" style={{ gap: 16 }}>
          <div className="fld grow" style={{ flex: "2 1 260px" }}>
            <label className="lbl" htmlFor="q">
              Buscar
            </label>
            <input
              id="q"
              className="inp"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ID, empresa o ubicación"
            />
          </div>
          <div className="fld grow" style={{ flex: "1 1 200px" }}>
            <label className="lbl" htmlFor="emp">
              Empresa
            </label>
            <select
              id="emp"
              className="inp"
              value={empresaFilter}
              onChange={(e) => setEmpresaFilter(e.target.value)}
            >
              <option value="todas">Todas las empresas ({empresas.length})</option>
              {empresas.map(([id, nombre]) => (
                <option key={id} value={id}>
                  {nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="pills" style={{ marginTop: 14 }}>
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`pill${filter === f.key ? " on" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label} · {f.key === "todos" ? devices.length : (porEstadoTotal[f.key] ?? 0)}
            </button>
          ))}
        </div>
      </section>

      {grupos.map((g) => (
        <DeviceGroup
          key={g.empresaId}
          empresaId={g.empresaId}
          empresaNombre={g.nombre}
          devices={g.devices}
          expanded={expanded.has(g.empresaId)}
          onToggle={(e) => toggleGrupo(g.empresaId, (e.target as HTMLDetailsElement).open)}
        />
      ))}

      {grupos.length === 0 && (
        <section className="card">
          <div className="empty">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </svg>
            <div className="strong" style={{ color: "var(--text)" }}>
              {devices.length === 0
                ? "Todavía no hay dispositivos"
                : "Sin dispositivos que coincidan"}
            </div>
            <div>
              {devices.length === 0
                ? "Anclá el primero desde Empresas."
                : "Probá limpiar el buscador o los filtros."}
            </div>
          </div>
        </section>
      )}
    </AdmShell>
  );
}

export default function DevicesPage() {
  return (
    <AuthGuard roles={["super_admin"]}>
      <DevicesContent />
    </AuthGuard>
  );
}
