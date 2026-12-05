"use client";

import { FormEvent, useState } from "react";
import type { Device } from "@/lib/types";

export function DevicePulseConfig({
  device,
  onSave,
  saving,
  error,
}: {
  device: Device;
  onSave: (pulsoMs: number | null, pulsoGapMs: number | null) => void;
  saving: boolean;
  error: string | null;
}) {
  const [pulsoMs, setPulsoMs] = useState(device.pulso_ms?.toString() ?? "");
  const [pulsoGapMs, setPulsoGapMs] = useState(device.pulso_gap_ms?.toString() ?? "");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave(pulsoMs.trim() ? Number(pulsoMs) : null, pulsoGapMs.trim() ? Number(pulsoGapMs) : null);
  }

  return (
    <div>
      <div className="lbl" style={{ marginBottom: 4 }}>
        Velocidad del pulso (coin-in)
      </div>
      <p className="hint" style={{ marginBottom: 10 }}>
        Duración de cada pulso y la pausa entre pulsos, en milisegundos — depende de qué tan
        rápido reconoce los créditos la placa de esta máquina. Vacío = usa el default del
        dispositivo (100ms / 100ms).
      </p>
      <form onSubmit={handleSubmit} className="row" style={{ gap: 16, alignItems: "flex-end" }}>
        <div className="fld grow">
          <label className="lbl" htmlFor={`pulso-${device.id}`}>
            Pulso (ms)
          </label>
          <input
            id={`pulso-${device.id}`}
            className="inp"
            value={pulsoMs}
            onChange={(e) => setPulsoMs(e.target.value)}
            inputMode="numeric"
            placeholder="100"
          />
        </div>
        <div className="fld grow">
          <label className="lbl" htmlFor={`pausa-${device.id}`}>
            Pausa (ms)
          </label>
          <input
            id={`pausa-${device.id}`}
            className="inp"
            value={pulsoGapMs}
            onChange={(e) => setPulsoGapMs(e.target.value)}
            inputMode="numeric"
            placeholder="100"
          />
        </div>
        <button type="submit" className="btn btn-s" style={{ minHeight: 48 }} disabled={saving}>
          {saving ? "Guardando..." : "Guardar"}
        </button>
      </form>
      {error && (
        <div className="al al-e" style={{ marginTop: 10 }} role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
