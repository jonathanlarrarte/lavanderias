"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import type { Device, DeviceTipo } from "@/lib/types";

/**
 * Una Raspberry Pi puede manejar dos máquinas (relé de 2 canales). La Pi se
 * vincula una sola vez; la segunda máquina se agrega acá con el "+", sin otro
 * código. La Pi muestra un solo QR y la app pregunta lavar o secar.
 */
export function SegundaMaquina({
  device,
  devices,
  agregar,
}: {
  device: Device;
  devices: Device[];
  agregar: (tipo: DeviceTipo, ubicacion: string) => Promise<unknown>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<DeviceTipo>(device.tipo === "lavadora" ? "secadora" : "lavadora");
  const [nombre, setNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (device.principal_id) {
    const pi = devices.find((d) => d.id === device.principal_id);
    return (
      <div className="small muted">
        Segunda máquina (canal 2 del relé) del dispositivo{" "}
        <span className="strong">{pi?.ubicacion ?? pi?.codigo ?? "principal"}</span>
      </div>
    );
  }

  const segunda = devices.find((d) => d.principal_id === device.id);
  if (segunda) {
    return (
      <div className="small muted">
        Canal 1: esta máquina · Canal 2:{" "}
        <span className="strong">
          {segunda.ubicacion ?? segunda.codigo} · {segunda.tipo === "secadora" ? "Secadora" : "Lavadora"}
        </span>
      </div>
    );
  }

  if (!abierto) {
    return (
      <button type="button" className="btn btn-g" onClick={() => setAbierto(true)} style={{ gap: 8 }}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Agregar segunda máquina
      </button>
    );
  }

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      await agregar(tipo, nombre.trim());
      setAbierto(false);
      setNombre("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo agregar");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="card-s" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <div className="strong">Segunda máquina en esta Raspberry Pi</div>
        <p className="hint" style={{ margin: "4px 0 0" }}>
          Va en el canal 2 del relé (pin 31). La Pi sigue mostrando un solo QR: al escanearlo, la app
          pregunta si lavar o secar. Tiene sus propios ciclos y precios.
        </p>
      </div>
      <div className="row" style={{ gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div className="fld" style={{ flex: "1 1 140px" }}>
          <span className="lbl">Tipo</span>
          <div className="pills">
            {(["lavadora", "secadora"] as const).map((t) => (
              <button key={t} type="button" className={`pill${tipo === t ? " on" : ""}`} onClick={() => setTipo(t)}>
                {t === "lavadora" ? "Lavadora" : "Secadora"}
              </button>
            ))}
          </div>
        </div>
        <div className="fld" style={{ flex: "2 1 180px" }}>
          <label className="lbl" htmlFor={`sm-${device.id}`}>
            Nombre
          </label>
          <input
            id={`sm-${device.id}`}
            className="inp"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={tipo === "secadora" ? "ej. Secadora Torre 1" : "ej. Lavadora 2"}
            maxLength={255}
          />
        </div>
      </div>
      {error && <div className="al al-w">{error}</div>}
      <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="btn btn-g" onClick={() => setAbierto(false)} disabled={guardando}>
          Cancelar
        </button>
        <button type="button" className="btn btn-p" onClick={guardar} disabled={guardando}>
          {guardando ? "Agregando..." : "Agregar"}
        </button>
      </div>
    </div>
  );
}
