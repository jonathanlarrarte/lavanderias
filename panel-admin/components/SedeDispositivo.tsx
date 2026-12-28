"use client";

import { FormEvent, useEffect, useState } from "react";
import type { Device } from "@/lib/types";

/** Sede de la Pi (ej. "Sede 1"). Se aplica también a su segunda máquina. La
 *  app agrupa las máquinas por sede para que nadie escanee la de otra. */
export function SedeDispositivo({
  device,
  devices,
  guardar,
}: {
  device: Device;
  devices: Device[];
  guardar: (sede: string | null) => Promise<void>;
}) {
  const [valor, setValor] = useState(device.sede ?? "");
  const [estado, setEstado] = useState<"" | "guardando" | "ok" | "error">("");
  useEffect(() => setValor(device.sede ?? ""), [device.sede]);
  const existentes = [...new Set(devices.map((d) => d.sede).filter((s): s is string => !!s))].sort();
  const listaId = `sedes-${device.id}`;

  if (device.principal_id) {
    return (
      <div className="small muted">
        Sede: <span className="strong">{device.sede ?? "sin sede"}</span> (la misma de la Pi; se cambia en la máquina del canal 1)
      </div>
    );
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEstado("guardando");
    try {
      await guardar(valor.trim() || null);
      setEstado("ok");
    } catch {
      setEstado("error");
    }
  }

  const cambio = valor.trim() !== (device.sede ?? "");
  return (
    <form onSubmit={enviar} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label className="lbl" htmlFor={`sede-${device.id}`}>
        Sede
      </label>
      <div className="row" style={{ gap: 10 }}>
        <input
          id={`sede-${device.id}`}
          className="inp"
          list={listaId}
          maxLength={80}
          placeholder="ej. Sede 1"
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            setEstado("");
          }}
          style={{ flex: 1, minWidth: 0 }}
        />
        <datalist id={listaId}>
          {existentes.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <button type="submit" className="btn btn-g" disabled={!cambio || estado === "guardando"}>
          {estado === "guardando" ? "Guardando…" : "Guardar"}
        </button>
      </div>
      <p className="hint" style={{ margin: 0 }}>
        {estado === "ok"
          ? "Guardada. La app ya agrupa esta máquina en su sede."
          : estado === "error"
            ? "No se pudo guardar la sede."
            : "La app agrupa las máquinas por sede y la muestra al escanear. Aplica también a la segunda máquina de esta Pi."}
      </p>
    </form>
  );
}
