"use client";

import { FormEvent, useRef, useState } from "react";
import { DEVICE_TIPO_LABELS, RUBRO_DEVICE_TIPOS } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import type { CompanyRubro, DeviceTipo } from "@/lib/types";

/** Ícono chico y estático (sin animación) para elegir Lavadora/Secadora en
 * las tarjetas de radio — mismas clases .mc que el resto del sistema de
 * diseño, no el componente animado de DeviceVisualCard (acá es solo un
 * selector, no un estado real de máquina). Para tipos sin ilustración
 * propia (garra/masajes/otro) cae a un genérico — hoy nunca pasa en la
 * práctica: ningún rubro salvo lavandería tiene más de un tipo, así que
 * este selector no se renderiza para esos casos. */
function TipoIcon({ tipo }: { tipo: DeviceTipo }) {
  if (tipo === "lavadora" || tipo === "secadora") {
    return (
      <svg className={`mc${tipo === "secadora" ? " dry" : ""}`} viewBox="0 -8 100 128" width="32" height="41" aria-hidden="true">
        <rect className="body" x="6" y="4" width="88" height="112" rx="14" />
        <path className="panel" d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" />
        <circle className="dial" cx="23" cy="17" r="6" />
        {tipo === "lavadora" ? (
          <rect className="slot" x="36" y="13" width="26" height="8" rx="4" />
        ) : (
          <path className="heat" d="M36 17q3.5-5 7 0t7 0t7 0" />
        )}
        <circle className="ring" cx="50" cy="75" r="32" />
        <circle className="glass" cx="50" cy="75" r="25" />
        <circle className="c1" cx="41" cy="69" r="7" />
        <circle className="c2" cx="58" cy="81" r="8" />
        <circle className="c3" cx="55" cy="65" r="5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

function DigitCode({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  function setDigit(i: number, d: string) {
    const clean = d.replace(/\D/g, "").slice(-1);
    const next = digits.slice();
    next[i] = clean;
    onChange(next.join(""));
    if (clean && i < 5) refs.current[i + 1]?.focus();
  }

  function handleKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  }

  return (
    <div className="digits">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="digit"
          type="text"
          inputMode="numeric"
          maxLength={1}
          aria-label={`Dígito ${i + 1}`}
          value={d}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
        />
      ))}
    </div>
  );
}

export function LinkDeviceDrawer({
  open,
  onClose,
  rubro,
  limitMessage,
  atLimit,
  onLinkByCode,
  onCreateManual,
  linkPending,
  linkError,
  manualPending,
  manualError,
}: {
  open: boolean;
  onClose: () => void;
  rubro: CompanyRubro;
  /** Omitido = sin tope (alta por super-admin). Presente = self-service,
   * acotado por el plan de la empresa. */
  limitMessage?: string;
  atLimit?: boolean;
  onLinkByCode: (codigo: string, tipo: DeviceTipo, ubicacion: string) => void;
  onCreateManual: (tipo: DeviceTipo, ubicacion: string) => void;
  linkPending: boolean;
  linkError: string | null;
  manualPending: boolean;
  manualError: string | null;
}) {
  const [theme] = useTheme();
  const allowedTipos = RUBRO_DEVICE_TIPOS[rubro];

  const [codigo, setCodigo] = useState("");
  const [tipo, setTipo] = useState<DeviceTipo>(allowedTipos[0]);
  const [ubicacion, setUbicacion] = useState("");

  const [manualTipo, setManualTipo] = useState<DeviceTipo>(allowedTipos[0]);
  const [manualUbicacion, setManualUbicacion] = useState("");

  const effectiveTipo = allowedTipos.includes(tipo) ? tipo : allowedTipos[0];
  const effectiveManualTipo = allowedTipos.includes(manualTipo) ? manualTipo : allowedTipos[0];

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onLinkByCode(codigo, effectiveTipo, ubicacion);
  }

  function handleManualSubmit(e: FormEvent) {
    e.preventDefault();
    onCreateManual(effectiveManualTipo, manualUbicacion);
  }

  return (
    <div className="adm" data-theme={theme}>
      <div className="drawer-scrim" onClick={onClose}>
        <div className="drawer" onClick={(e) => e.stopPropagation()}>
          <div className="row" style={{ alignItems: "flex-start", justifyContent: "space-between", flexWrap: "nowrap", gap: 16, padding: "28px 28px 0" }}>
            <div>
              <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-.3px" }}>Vincular dispositivo</h2>
              <p className="hint" style={{ marginTop: 8, fontSize: 14 }}>
                Prendé el dispositivo y escribí el código de 6 dígitos que muestra en pantalla. Se
                vincula solo, sin pasos con el certificado.
              </p>
            </div>
            <button type="button" className="x" aria-label="Cerrar panel" onClick={onClose}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <div className="drawer-body">
            <form id="link-device-form" onSubmit={handleSubmit} className="stack" style={{ padding: "20px 28px 0" }}>
              {limitMessage && (
                <div className="al al-i">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8h.01M11 12h1v4h1" />
                  </svg>
                  {limitMessage}
                </div>
              )}

              <fieldset style={{ margin: 0, padding: 0, border: 0 }}>
                <legend className="lbl" style={{ padding: 0 }}>
                  Código del dispositivo
                </legend>
                <div style={{ marginTop: 10 }}>
                  <DigitCode value={codigo} onChange={setCodigo} />
                </div>
              </fieldset>

              {allowedTipos.length > 1 && (
                <fieldset style={{ margin: 0, padding: 0, border: 0 }}>
                  <legend className="lbl" style={{ padding: 0 }}>
                    Tipo
                  </legend>
                  <div className="row" style={{ gap: 12, marginTop: 10, flexWrap: "nowrap" }}>
                    {allowedTipos.map((t) => (
                      <label key={t} className={`opt${effectiveTipo === t ? " on" : ""}`}>
                        <input type="radio" name="tipo" checked={effectiveTipo === t} onChange={() => setTipo(t)} />
                        <TipoIcon tipo={t} />
                        {DEVICE_TIPO_LABELS[t]}
                      </label>
                    ))}
                  </div>
                  <div className="hint" style={{ marginTop: 8 }}>
                    Tu rubro admite {allowedTipos.map((t) => DEVICE_TIPO_LABELS[t].toLowerCase()).join(" y ")}. Si
                    solo admitiera un tipo, este paso no aparecería.
                  </div>
                </fieldset>
              )}

              <div className="fld">
                <label className="lbl" htmlFor="ldd-nombre">
                  Nombre / ubicación
                </label>
                <input
                  id="ldd-nombre"
                  className="inp"
                  type="text"
                  value={ubicacion}
                  onChange={(e) => setUbicacion(e.target.value)}
                  placeholder="ej. Local Centro, silla 2"
                />
              </div>

              {linkError && (
                <div className="al al-e" role="alert">
                  {linkError}
                </div>
              )}

              <button type="submit" className="btn btn-p btn-lg btn-block" disabled={linkPending || atLimit}>
                {linkPending ? "Vinculando..." : "Vincular dispositivo"}
              </button>
            </form>

            <div style={{ padding: "20px 28px 24px" }}>
              <details className="acc">
                <summary>
                  <span className="strong" style={{ fontSize: 14 }}>
                    Registrar sin certificado
                  </span>
                  <span className="bd bd-w">Modo prueba</span>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginLeft: "auto", color: "var(--muted)" }}>
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </summary>
                <div className="acc-b">
                  <p className="hint">
                    Atajo sin certificado ni dispositivo real, útil para probar la plataforma sin
                    esperar al hardware. Un dispositivo creado así no puede conectarse por mTLS.
                  </p>
                  <form onSubmit={handleManualSubmit} className="row" style={{ gap: 12, alignItems: "flex-end" }}>
                    {allowedTipos.length > 1 && (
                      <div className="fld">
                        <label className="lbl" htmlFor="ldd-manual-tipo">
                          Tipo
                        </label>
                        <select
                          id="ldd-manual-tipo"
                          className="inp"
                          value={effectiveManualTipo}
                          onChange={(e) => setManualTipo(e.target.value as DeviceTipo)}
                        >
                          {allowedTipos.map((t) => (
                            <option key={t} value={t}>
                              {DEVICE_TIPO_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="fld grow">
                      <label className="lbl" htmlFor="ldd-manual-nombre">
                        Nombre / ubicación
                      </label>
                      <input
                        id="ldd-manual-nombre"
                        className="inp"
                        type="text"
                        value={manualUbicacion}
                        onChange={(e) => setManualUbicacion(e.target.value)}
                        placeholder="ej. Local Centro, silla 2"
                      />
                    </div>
                    <button type="submit" className="btn btn-s" disabled={manualPending}>
                      {manualPending ? "Registrando..." : "Registrar"}
                    </button>
                  </form>
                  {manualError && (
                    <div className="al al-e" role="alert">
                      {manualError}
                    </div>
                  )}
                </div>
              </details>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
