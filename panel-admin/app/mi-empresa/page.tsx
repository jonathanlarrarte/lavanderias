"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { SegundaMaquina } from "@/components/SegundaMaquina";
import { SedeDispositivo } from "@/components/SedeDispositivo";
import { InicioCiclo } from "@/components/InicioCiclo";
import { LaundryMachineIcon } from "@/components/LaundryMachineIcon";
import { LinkDeviceDrawer } from "@/components/LinkDeviceDrawer";
import { api, ApiError } from "@/lib/api";
import { getUserClaims } from "@/lib/auth";
import {
  AMBIENTE_BADGE,
  AMBIENTE_LABELS,
  DEVICE_ESTADO_BADGE,
  DEVICE_ESTADO_LABELS,
  DEVICE_TIPO_LABELS,
  formatCentavos,
  isDeviceOnline,
  lavanderiaPillFor,
} from "@/lib/format";
import type { Device, DeviceSessionStats, DeviceTipo, PricingModalidad } from "@/lib/types";

/** Ícono genérico de respaldo —
 * mismo lenguaje que .tile-art, sin la metáfora de máquina de lavandería. */
function GenericDeviceIcon() {
  return (
    <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="var(--muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

function DevicePricingPlans({ device, otra }: { device: Device; otra?: Device }) {
  const deviceId = device.id;
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [modalidad, setModalidad] = useState<PricingModalidad>("tiempo");
  const [valor, setValor] = useState("");
  const [precio, setPrecio] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [planError, setPlanError] = useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: ["me", "pricing-plans"],
    queryFn: api.listMyPricingPlans,
  });
  const devicePlans = (plansQuery.data ?? []).filter((p) => p.device_id === deviceId);

  function resetForm() {
    setEditingId(null);
    setNombre("");
    setModalidad("tiempo");
    setValor("");
    setPrecio("");
    setDescripcion("");
    setPlanError(null);
  }

  function startEditing(plan: (typeof devicePlans)[number]) {
    setEditingId(plan.id);
    setNombre(plan.nombre);
    setModalidad(plan.modalidad);
    setValor(String(plan.valor));
    setPrecio(String(plan.precio_centavos / 100));
    setDescripcion(plan.descripcion ?? "");
    setPlanError(null);
  }

  const createMutation = useMutation({
    mutationFn: () =>
      api.createMyPricingPlan({
        device_id: deviceId,
        nombre,
        modalidad,
        valor: Number(valor),
        precio_centavos: Math.round(Number(precio) * 100),
        descripcion: descripcion.trim() || null,
      }),
    onSuccess: () => {
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["me", "pricing-plans"] });
    },
    onError: (err) => setPlanError(err instanceof ApiError ? err.message : "Error creando el plan"),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.updateMyPricingPlan(editingId!, {
        nombre,
        modalidad,
        valor: Number(valor),
        precio_centavos: Math.round(Number(precio) * 100),
        descripcion: descripcion.trim() || null,
      }),
    onSuccess: () => {
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["me", "pricing-plans"] });
    },
    onError: (err) => setPlanError(err instanceof ApiError ? err.message : "Error guardando el plan"),
  });

  const deleteMutation = useMutation({
    mutationFn: (planId: string) => api.deleteMyPricingPlan(planId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me", "pricing-plans"] }),
  });

  return (
    <div>
      <div className="lbl" style={{ marginBottom: 4 }}>
        Ciclos de la {DEVICE_TIPO_LABELS[device.tipo].toLowerCase()}
      </div>
      <p className="hint" style={{ marginBottom: 8 }}>
        Solo se cobran en {device.ubicacion || device.codigo} ({device.codigo}).
        {otra
          ? ` La ${DEVICE_TIPO_LABELS[otra.tipo].toLowerCase()} (${otra.codigo}) tiene sus propios ciclos en su tarjeta.`
          : ""}
      </p>
      {devicePlans.length === 0 && (
        <p className="hint" style={{ marginBottom: 8 }}>
          Sin ciclos todavía: esta máquina no puede cobrar nada.
        </p>
      )}
      {devicePlans.length > 0 && (
        <ul>
          {devicePlans.map((plan) => (
            <li key={plan.id} className="li">
              <div className="grow">
                <div className="strong">{plan.nombre}</div>
                <div className="small muted">
                  {plan.valor} min{plan.descripcion ? ` · ${plan.descripcion}` : ""}
                </div>
              </div>
              <span className="strong">{formatCentavos(plan.precio_centavos)}</span>
              <button type="button" className="btn btn-g" onClick={() => startEditing(plan)}>
                Editar
              </button>
              <button
                type="button"
                className="btn btn-g"
                style={{ color: "var(--err)" }}
                onClick={() => deleteMutation.mutate(plan.id)}
                disabled={deleteMutation.isPending}
              >
                Borrar
              </button>
            </li>
          ))}
        </ul>
      )}
      {editingId && (
        <p className="hint" style={{ marginTop: 10 }}>
          Editando &quot;{devicePlans.find((p) => p.id === editingId)?.nombre}&quot; —{" "}
          <button
            type="button"
            onClick={resetForm}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "var(--accent)",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            cancelar
          </button>
        </p>
      )}
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (editingId) updateMutation.mutate();
          else createMutation.mutate();
        }}
        className="row"
        style={{ gap: 12, marginTop: 14, alignItems: "flex-end" }}
      >
        <div className="fld" style={{ flex: "2 1 160px" }}>
          <label className="lbl" htmlFor={`pn-${deviceId}`}>
            Nombre
          </label>
          <input
            id={`pn-${deviceId}`}
            className="inp"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="ej. Lavado rápido"
            required
          />
        </div>
        <div className="fld" style={{ flex: "2 1 160px" }}>
          <label className="lbl" htmlFor={`pd-${deviceId}`}>
            Descripción (opcional)
          </label>
          <input
            id={`pd-${deviceId}`}
            className="inp"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="ej. Agua caliente"
            maxLength={60}
          />
        </div>
        <div className="fld" style={{ flex: "1 1 90px" }}>
          <label className="lbl" htmlFor={`pv-${deviceId}`}>
            Minutos del ciclo
          </label>
          <input
            id={`pv-${deviceId}`}
            className="inp"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            inputMode="numeric"
            placeholder="30"
            required
          />
        </div>
        <div className="fld" style={{ flex: "1 1 110px" }}>
          <label className="lbl" htmlFor={`pp-${deviceId}`}>
            Precio
          </label>
          <input
            id={`pp-${deviceId}`}
            className="inp"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
            inputMode="decimal"
            placeholder="5000"
            required
          />
        </div>
        <button
          type="submit"
          className="btn btn-p"
          style={{ minHeight: 48 }}
          disabled={createMutation.isPending || updateMutation.isPending}
        >
          {editingId
            ? updateMutation.isPending
              ? "Guardando..."
              : "Guardar"
            : createMutation.isPending
              ? "Agregando..."
              : "Agregar"}
        </button>
      </form>
      {planError && (
        <div className="al al-e" style={{ marginTop: 10 }} role="alert">
          {planError}
        </div>
      )}
    </div>
  );
}

function DeviceDetailModal({
  device,
  devices,
  deviceStats,
  onClose,
}: {
  device: Device;
  devices: Device[];
  deviceStats?: DeviceSessionStats;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [showDelete, setShowDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const online = isDeviceOnline(device.ultimo_heartbeat_at);

  const deleteMutation = useMutation({
    mutationFn: (confirmId: string) => api.deleteMyDevice(device.id, confirmId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["me", "devices"] });
      queryClient.invalidateQueries({ queryKey: ["me", "company"] });
      queryClient.invalidateQueries({ queryKey: ["me", "stats"] });
      onClose();
    },
    onError: (err) => {
      setDeleteError(err instanceof ApiError ? err.message : "Error borrando el dispositivo");
    },
  });

  return (
    <div className="stage" style={{ position: "fixed", inset: 0, zIndex: 40 }} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h2 style={{ fontSize: 19, fontWeight: 700 }}>{device.ubicacion ?? "Sin ubicación"}</h2>
            {device.codigo && <div className="mono small muted">Código {device.codigo}</div>}
            <div className="row" style={{ gap: 8, marginTop: 8 }}>
              <span className={`conn ${online ? "ok" : ""}`}>
                <span className={`dot ${online ? "dot-ok" : ""}`} />
                {online ? "Conectado" : "Desconectado"}
              </span>
              <span className={`bd ${DEVICE_ESTADO_BADGE[device.estado]}`}>
                {DEVICE_ESTADO_LABELS[device.estado]}
              </span>
            </div>
          </div>
          <button type="button" className="x" aria-label="Cerrar" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {deviceStats && (
          <div className="grid" style={{ gridTemplateColumns: "repeat(3,1fr)", textAlign: "center" }}>
            <div>
              <div className="strong" style={{ fontSize: 17, color: "var(--accent)" }}>
                {formatCentavos(deviceStats.ingresos_centavos)}
              </div>
              <div className="small muted">Ingresos</div>
            </div>
            <div>
              <div className="strong" style={{ fontSize: 17 }}>
                {deviceStats.transacciones_exitosas}
              </div>
              <div className="small muted">Exitosas</div>
            </div>
            <div>
              <div className="strong" style={{ fontSize: 17 }}>
                {deviceStats.transacciones_no_aprobadas}
              </div>
              <div className="small muted">No aprob.</div>
            </div>
          </div>
        )}

        <hr className="rule" />
        <SegundaMaquina
          device={device}
          devices={devices}
          agregar={async (tipo, ubicacion) => {
            await api.addMySecondMachine(device.id, tipo, ubicacion);
            await queryClient.invalidateQueries({ queryKey: ["me", "devices"] });
            await queryClient.invalidateQueries({ queryKey: ["me", "company"] });
          }}
        />

        <hr className="rule" />
        <SedeDispositivo
          device={device}
          devices={devices}
          guardar={async (sede) => {
            await api.setMyDeviceSede(device.id, sede);
            await queryClient.invalidateQueries({ queryKey: ["me", "devices"] });
          }}
        />

        <hr className="rule" />
        <DevicePricingPlans
          device={device}
          otra={devices.find((d) => d.id !== device.id && (d.principal_id === device.id || device.principal_id === d.id))}
        />

        <hr className="rule" />
        <div>
          <div className="strong" style={{ color: "var(--err)" }}>
            Eliminar dispositivo
          </div>
          <p className="hint" style={{ marginTop: 4, marginBottom: 10 }}>
            Se borra de tu cuenta y libera un lugar en tu plan.
          </p>
          <button
            type="button"
            className="btn btn-d"
            onClick={() => {
              setDeleteError(null);
              setShowDelete(true);
            }}
          >
            Eliminar dispositivo
          </button>
        </div>

        {showDelete && (
          <ConfirmDeleteDialog
            title="Eliminar dispositivo"
            description={`Esto borra "${device.ubicacion ?? "este dispositivo"}" (${DEVICE_TIPO_LABELS[device.tipo]}) para siempre — junto con sus planes de precio, sesiones e historial. No se puede deshacer.`}
            confirmPhrase={device.id}
            confirmLabel="Pegá el ID del dispositivo para confirmar"
            confirmButtonLabel="Eliminar dispositivo"
            pending={deleteMutation.isPending}
            error={deleteError}
            onClose={() => setShowDelete(false)}
            onConfirm={() => deleteMutation.mutate(device.id)}
          />
        )}
      </div>
    </div>
  );
}

function DeviceCard({
  device,
  devices,
  onOpen,
}: {
  device: Device;
  devices: Device[];
  onOpen: () => void;
}) {
  const puedeSegunda = !device.principal_id && !devices.some((d) => d.principal_id === device.id);
  const online = isDeviceOnline(device.ultimo_heartbeat_at);
  const isLavanderia = device.tipo === "lavadora" || device.tipo === "secadora";
  const pill = isLavanderia
    ? lavanderiaPillFor(device.estado, online)
    : { label: DEVICE_ESTADO_LABELS[device.estado], cls: DEVICE_ESTADO_BADGE[device.estado] };

  const machineState = !online
    ? "off"
    : device.estado === "active"
      ? "running"
      : device.estado === "suspendido"
        ? "suspended"
        : "idle";

  return (
    <article className="dev">
      <div className="dev-art" style={{ position: "relative" }}>
        <span className="bd bd-a dev-tag">
          {DEVICE_TIPO_LABELS[device.tipo]}
          {device.codigo ? ` · ${device.codigo}` : ""}
          {device.principal_id ? " · canal 2" : ""}
          {device.sede ? ` · 📍 ${device.sede}` : ""}
        </span>
        {puedeSegunda && (
          <button
            type="button"
            onClick={onOpen}
            aria-label="Agregar segunda máquina a este dispositivo"
            title="Agregar segunda máquina (lavadora o secadora) a esta Raspberry Pi"
            style={{
              position: "absolute", top: 10, right: 10, width: 34, height: 34, borderRadius: "50%",
              border: "1px solid var(--line, rgba(0,0,0,.12))", background: "var(--card, #fff)",
              display: "grid", placeItems: "center", cursor: "pointer", color: "var(--accent)",
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
        {isLavanderia ? (
          <LaundryMachineIcon kind={device.tipo as "lavadora" | "secadora"} state={machineState} size={100} />
        ) : (
          <GenericDeviceIcon />
        )}
      </div>
      <div>
        <h3 style={{ fontSize: 17, fontWeight: 600 }}>{device.ubicacion ?? "Sin ubicación"}</h3>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <span className={`conn ${online ? "ok" : ""}`}>
            <span className={`dot ${online ? "dot-ok" : ""}`} />
            {online ? "Conectado" : "Desconectado"}
          </span>
          <span className={`bd ${pill.cls}`} style={{ marginLeft: "auto" }}>
            {pill.label}
          </span>
        </div>
      </div>
      {!online && (
        <div className="al al-w">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16h.01" />
          </svg>
          Revisá que tenga corriente e internet.
        </div>
      )}
      <button type="button" className="btn btn-s btn-block" onClick={onOpen}>
        Configurar
      </button>
    </article>
  );
}

const DEVICE_FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "online", label: "En línea" },
  { key: "offline", label: "Sin conexión" },
] as const;

function MiEmpresaContent() {
  const queryClient = useQueryClient();

  const companyQuery = useQuery({ queryKey: ["me", "company"], queryFn: api.getMyCompany });
  const devicesQuery = useQuery({ queryKey: ["me", "devices"], queryFn: api.listMyDevices });
  const statsQuery = useQuery({ queryKey: ["me", "stats"], queryFn: api.getMyStats });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deviceFilter, setDeviceFilter] = useState<(typeof DEVICE_FILTERS)[number]["key"]>("todos");
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);

  function invalidateDeviceQueries() {
    queryClient.invalidateQueries({ queryKey: ["me", "devices"] });
    queryClient.invalidateQueries({ queryKey: ["me", "company"] });
    queryClient.invalidateQueries({ queryKey: ["me", "stats"] });
  }

  const linkEnrollmentMutation = useMutation({
    mutationFn: (vars: { codigo: string; tipo: DeviceTipo; ubicacion: string }) =>
      api.linkMyEnrollment(vars.codigo, vars.tipo, vars.ubicacion),
    onSuccess: () => {
      setPairingError(null);
      setDrawerOpen(false);
      invalidateDeviceQueries();
    },
    onError: (err) => {
      setPairingError(err instanceof ApiError ? err.message : "Error vinculando el dispositivo");
    },
  });

  const createDeviceMutation = useMutation({
    mutationFn: (vars: { tipo: DeviceTipo; ubicacion: string }) => api.createMyDevice(vars.tipo, vars.ubicacion),
    onSuccess: () => {
      setDeviceError(null);
      setDrawerOpen(false);
      invalidateDeviceQueries();
    },
    onError: (err) => {
      setDeviceError(err instanceof ApiError ? err.message : "Error dando de alta el dispositivo");
    },
  });

  const company = companyQuery.data;
  const devices = devicesQuery.data ?? [];
  const stats = statsQuery.data;
  const atLimit = company ? company.device_count >= company.max_devices : false;
  const remaining = company ? Math.max(0, company.max_devices - company.device_count) : 0;

  const online = devices.filter((d) => isDeviceOnline(d.ultimo_heartbeat_at)).length;
  const filteredDevices = devices.filter((d) => {
    if (deviceFilter === "todos") return true;
    const isOnline = isDeviceOnline(d.ultimo_heartbeat_at);
    return deviceFilter === "online" ? isOnline : !isOnline;
  });

  return (
    <AdmShell>
      <header className="ph">
        <div style={{ minWidth: 0 }}>
          <h1 className="ph-t">{company?.nombre ?? "Mi empresa"}</h1>
          <p className="ph-s">Gestioná tus dispositivos y seguí tus ingresos en un solo lugar.</p>
        </div>
        {company && (
          <div className="row" style={{ gap: 16 }}>
            <div className="card" style={{ padding: "12px 16px", borderRadius: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <span className="bd bd-a">{company.plan_nombre ?? "Sin plan"}</span>
                <span className={`bd ${AMBIENTE_BADGE[company.ambiente]}`}>{AMBIENTE_LABELS[company.ambiente]}</span>
              </div>
              {company.max_devices > 0 && (
                <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
                  <div className="bar" style={{ width: 150 }}>
                    <i style={{ width: `${Math.min(100, Math.round((company.device_count / company.max_devices) * 100))}%` }} />
                  </div>
                  <span className="small muted" style={{ whiteSpace: "nowrap" }}>
                    {company.device_count} de {company.max_devices} dispositivos
                  </span>
                </div>
              )}
            </div>
            <button type="button" className="btn btn-p btn-lg" onClick={() => setDrawerOpen(true)} disabled={atLimit || company.max_devices === 0}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Vincular dispositivo
            </button>
          </div>
        )}
      </header>

      {company && company.max_devices === 0 && (
        <div className="al al-w">
          Todavía no tenés un plan activo — contactá a la plataforma para suscribirte antes de dar
          de alta un dispositivo.
        </div>
      )}

      {stats && (
        <section className="kpis" aria-label="Indicadores">
          <div className="kpi hl">
            <div className="kpi-l">Ingresos totales</div>
            <div className="kpi-v">{formatCentavos(stats.ingresos_centavos)}</div>
            <div className="kpi-h">Suma de las transacciones exitosas.</div>
          </div>
          <div className="kpi">
            <div className="kpi-l">Transacciones exitosas</div>
            <div className="kpi-v">{stats.transacciones_exitosas}</div>
          </div>
          <div className="kpi">
            <div className="kpi-l">No aprobadas</div>
            <div className="kpi-v">{stats.transacciones_no_aprobadas}</div>
            <div className="kpi-h">Depende del webhook de Efí Pay.</div>
          </div>
          <div className="kpi">
            <div className="kpi-l">Dispositivos</div>
            <div className="kpi-v">{stats.devices_total}</div>
            <div className="kpi-h">{stats.devices_online} en línea</div>
          </div>
          <div className="kpi">
            <div className="kpi-l">Sesiones</div>
            <div className="kpi-v">{stats.sesiones_total}</div>
          </div>
          <div className="kpi">
            <div className="kpi-l">Pendientes</div>
            <div className="kpi-v">{stats.sesiones_por_estado.pendiente ?? 0}</div>
          </div>
        </section>
      )}

      {company && <InicioCiclo company={company} esAdmin={getUserClaims()?.rol === "empresa_admin"} />}

      <section aria-label="Dispositivos" className="stack" style={{ gap: 18 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 600 }}>Tus dispositivos</h2>
            <div className="card-s">
              {devices.length} en total · {online} en línea
            </div>
          </div>
          {devices.length > 0 && (
            <div className="pills">
              {DEVICE_FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`pill${deviceFilter === f.key ? " on" : ""}`}
                  onClick={() => setDeviceFilter(f.key)}
                >
                  {f.label} · {f.key === "todos" ? devices.length : f.key === "online" ? online : devices.length - online}
                </button>
              ))}
            </div>
          )}
        </div>

        {devices.length === 0 ? (
          <div className="empty">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </svg>
            <div className="strong" style={{ color: "var(--text)" }}>
              Todavía no diste de alta ningún dispositivo
            </div>
            <div>Usá el botón &quot;Vincular dispositivo&quot; de arriba para empezar.</div>
          </div>
        ) : (
          <div className="devs">
            {filteredDevices.map((device) => (
              <DeviceCard key={device.id} device={device} devices={devices} onOpen={() => setSelectedDeviceId(device.id)} />
            ))}
            {!atLimit && company && company.max_devices > 0 && (
              <button type="button" className="dev-add" onClick={() => setDrawerOpen(true)}>
                <span className="plus">
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <span className="strong" style={{ fontSize: 16 }}>
                  Vincular otro dispositivo
                </span>
                <span className="muted small">Te quedan {remaining} en tu plan</span>
              </button>
            )}
          </div>
        )}
      </section>

      {company && (
        <LinkDeviceDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          limitMessage={`Usás ${company.device_count} de ${company.max_devices} dispositivos.${remaining > 0 ? ` Te quedan ${remaining}.` : ""}`}
          atLimit={atLimit}
          onLinkByCode={(codigo, tipo, ubicacion) => linkEnrollmentMutation.mutate({ codigo, tipo, ubicacion })}
          onCreateManual={(tipo, ubicacion) => createDeviceMutation.mutate({ tipo, ubicacion })}
          linkPending={linkEnrollmentMutation.isPending}
          linkError={pairingError}
          manualPending={createDeviceMutation.isPending}
          manualError={deviceError}
        />
      )}

      {selectedDeviceId &&
        (() => {
          const selected = devices.find((d) => d.id === selectedDeviceId);
          if (!selected) return null;
          return (
            <DeviceDetailModal
              device={selected}
              devices={devices}
              deviceStats={stats?.por_dispositivo.find((d) => d.device_id === selected.id)}
              onClose={() => setSelectedDeviceId(null)}
            />
          );
        })()}
    </AdmShell>
  );
}

export default function MiEmpresaPage() {
  return (
    <AuthGuard roles={["empresa_admin", "operador"]}>
      <MiEmpresaContent />
    </AuthGuard>
  );
}
