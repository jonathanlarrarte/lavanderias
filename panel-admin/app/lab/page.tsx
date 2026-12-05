"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AdmShell } from "@/components/AdmShell";
import { AuthGuard } from "@/components/AuthGuard";
import { LaundryMachineIcon } from "@/components/LaundryMachineIcon";
import { api, ApiError } from "@/lib/api";
import { DEVICE_TIPO_LABELS, formatCentavos, isDeviceOnline } from "@/lib/format";
import type { DeviceWithCompany } from "@/lib/types";

// El dispositivo de laboratorio (hoy: el de unyrealsoft) es el que se usa
// para validar que todo el flujo real (pantalla → checkout-web → Efí Pay →
// MQTT) sigue andando de punta a punta, sin arriesgar el dispositivo de
// ninguna empresa real. Filtra por nombre de empresa en vez de un id fijo
// para no hardcodear un UUID que puede cambiar si se recrea la empresa.
const LAB_EMPRESA_NOMBRE = "unyrealsoft";

function LabTileIcon({ device }: { device: DeviceWithCompany }) {
  if (device.tipo === "lavadora" || device.tipo === "secadora") {
    return <LaundryMachineIcon kind={device.tipo} state="idle" size={40} />;
  }
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="var(--muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

function LabDeviceCard({ device }: { device: DeviceWithCompany }) {
  const [selectedPlan, setSelectedPlan] = useState("");
  const [result, setResult] = useState<{ checkout_url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const online = isDeviceOnline(device.ultimo_heartbeat_at);

  const plansQuery = useQuery({
    queryKey: ["lab", "pricing-plans", device.id],
    queryFn: () => api.listDeviceLabPricingPlans(device.id),
  });

  const testMutation = useMutation({
    mutationFn: () => api.createLabTestSession(device.id, selectedPlan),
    onSuccess: (data) => {
      setResult(data);
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Error generando la sesión de prueba");
      setResult(null);
    },
  });

  const plans = plansQuery.data ?? [];

  return (
    <article className="card" style={{ flex: "1 1 440px" }}>
      <div className="row" style={{ flexWrap: "nowrap", gap: 14 }}>
        <span className="tile-art" style={{ width: 56, height: 68, flex: "none" }}>
          <LabTileIcon device={device} />
        </span>
        <div className="grow">
          <div className="strong" style={{ fontSize: 17 }}>
            {device.ubicacion ?? "Sin ubicación"}
          </div>
          <div className="row" style={{ gap: 10, marginTop: 4 }}>
            <span className={`conn ${online ? "ok" : ""}`}>
              <span className={`dot ${online ? "dot-ok" : ""}`} />
              {online ? "Conectado" : "Desconectado"}
            </span>
            <span className="small muted mono">{DEVICE_TIPO_LABELS[device.tipo]} · {device.empresa_nombre}</span>
          </div>
        </div>
      </div>

      {plans.length === 0 ? (
        <p className="hint" style={{ marginTop: 18 }}>
          Este dispositivo todavía no tiene ningún plan de precio — agregale uno primero desde
          Empresas.
        </p>
      ) : (
        <div className="row" style={{ gap: 12, marginTop: 18, alignItems: "flex-end" }}>
          <div className="fld grow">
            <label className="lbl" htmlFor={`lp-${device.id}`}>
              Plan de precio
            </label>
            <select id={`lp-${device.id}`} className="inp" value={selectedPlan} onChange={(e) => setSelectedPlan(e.target.value)}>
              <option value="">Elegí un plan…</option>
              {plans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.nombre} · {formatCentavos(plan.precio_centavos)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn btn-p"
            style={{ minHeight: 48 }}
            onClick={() => testMutation.mutate()}
            disabled={!selectedPlan || testMutation.isPending}
          >
            {testMutation.isPending ? "Generando..." : "Generar sesión de prueba"}
          </button>
        </div>
      )}

      {result ? (
        <>
          <hr className="rule" style={{ margin: "20px 0" }} />
          <div className="al al-ok" style={{ marginBottom: 14 }}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5L20 7" />
            </svg>
            Sesión creada. El QR ya está en la pantalla del dispositivo.
          </div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            Link de checkout
          </div>
          <div className="secret" style={{ fontSize: 13, fontWeight: 500 }}>
            <a
              href={result.checkout_url}
              target="_blank"
              rel="noreferrer"
              style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "inherit" }}
            >
              {result.checkout_url}
            </a>
            <button
              type="button"
              className="btn btn-s"
              style={{ minHeight: 40, background: "transparent", color: "var(--code-ink)", borderColor: "rgba(255,255,255,.3)" }}
              onClick={() => navigator.clipboard.writeText(result.checkout_url)}
            >
              Copiar
            </button>
          </div>
        </>
      ) : (
        <div className="empty" style={{ marginTop: 20 }}>
          <div className="strong" style={{ color: "var(--text)" }}>
            Todavía no generaste una sesión
          </div>
          <div>Elegí un plan y generá una para ver el QR en la pantalla del dispositivo.</div>
        </div>
      )}
      {error && (
        <div className="al al-e" style={{ marginTop: 14 }} role="alert">
          {error}
        </div>
      )}
    </article>
  );
}

function LabContent() {
  const devicesQuery = useQuery({ queryKey: ["admin", "devices"], queryFn: api.listAllDevices });
  const labDevices = (devicesQuery.data ?? []).filter(
    (d) => d.empresa_nombre.toLowerCase() === LAB_EMPRESA_NOMBRE
  );

  return (
    <AdmShell>
      <header className="ph">
        <div>
          <h1 className="ph-t">Lab</h1>
          <p className="ph-s">Probá el flujo de pago completo con los dispositivos del laboratorio.</p>
        </div>
      </header>

      <div className="al al-w">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
        </svg>
        Los dispositivos son reales: el QR aparece en su pantalla física y el link de checkout
        también es real.
      </div>

      {devicesQuery.isLoading && <p className="muted small">Cargando…</p>}

      {!devicesQuery.isLoading && labDevices.length === 0 && (
        <div className="card">
          <p className="hint">
            No se encontró ningún dispositivo de la empresa &quot;{LAB_EMPRESA_NOMBRE}&quot; — dala
            de alta o vinculá un dispositivo a esa empresa desde Empresas para tener un
            dispositivo de laboratorio.
          </p>
        </div>
      )}

      <div className="cols">
        {labDevices.map((device) => (
          <LabDeviceCard key={device.id} device={device} />
        ))}
      </div>
    </AdmShell>
  );
}

export default function LabPage() {
  return (
    <AuthGuard roles={["super_admin"]}>
      <LabContent />
    </AuthGuard>
  );
}
