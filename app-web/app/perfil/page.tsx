"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useFoto } from "@/components/Cabecera";
import { CampoClave } from "@/components/CampoClave";
import { api, ApiError, clearToken } from "@/lib/api";
import { iniciales } from "@/lib/format";
import { useSesion } from "@/lib/sesion";
import type { Me } from "@/lib/types";

/** Reduce la foto a 256px en JPEG para que quepa en localStorage. */
function reducir(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const lado = 256;
      const c = document.createElement("canvas");
      c.width = lado;
      c.height = lado;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, lado, lado);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(archivo);
  });
}

function Interruptor({ on, titulo, sub, onChange }: { on: boolean; titulo: string; sub: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      style={{ display: "flex", alignItems: "center", gap: 14, width: "100%", padding: "14px 0", border: "none", background: "none", textAlign: "left", cursor: "pointer", color: "inherit" }}
    >
      <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
        <span className="lbl">{titulo}</span>
        <span className="sub small">{sub}</span>
      </span>
      <span className={`toggle${on ? " on" : ""}`}>
        <i />
      </span>
    </button>
  );
}

export default function PerfilPage() {
  const { me } = useSesion();
  const qc = useQueryClient();
  const router = useRouter();
  const [foto, setFoto] = useFoto();
  const archivo = useRef<HTMLInputElement>(null);
  const [datos, setDatos] = useState({ nombre: "", celular: "", apartamento: "" });
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);
  const [clave, setClave] = useState<{ abierta: boolean; actual: string; nueva: string }>({ abierta: false, actual: "", nueva: "" });

  useEffect(() => {
    if (me) setDatos({ nombre: me.nombre, celular: me.celular ?? "", apartamento: me.apartamento ?? "" });
  }, [me]);

  const guardar = useMutation({
    mutationFn: api.updateMe,
    onSuccess: (nuevo: Me) => {
      qc.setQueryData(["me"], nuevo);
      setAviso({ tipo: "ok", texto: "Cambios guardados." });
    },
    onError: (e) => setAviso({ tipo: "err", texto: e instanceof ApiError ? e.message : "No pudimos guardar." }),
  });

  const cambiar = useMutation({
    mutationFn: () => api.cambiarPassword(clave.actual, clave.nueva),
    onSuccess: () => {
      setClave({ abierta: false, actual: "", nueva: "" });
      setAviso({ tipo: "ok", texto: "Contraseña actualizada." });
    },
    onError: (e) =>
      setAviso({
        tipo: "err",
        texto: e instanceof ApiError && e.status === 400 ? "La contraseña actual no es correcta." : e instanceof ApiError ? e.message : "No pudimos cambiarla.",
      }),
  });

  if (!me) {
    return (
      <main className="app">
        <div className="cuerpo" style={{ gap: 14, paddingTop: 30 }}>
          {[80, 200, 140].map((h) => (
            <div key={h} className="esqueleto" style={{ height: h, borderRadius: 24 }} />
          ))}
        </div>
      </main>
    );
  }

  const sucio = datos.nombre.trim() !== me.nombre || datos.celular.trim() !== (me.celular ?? "") || datos.apartamento.trim() !== (me.apartamento ?? "");

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    guardar.mutate({ nombre: datos.nombre.trim(), celular: datos.celular.trim() || null, apartamento: datos.apartamento.trim() || null });
  }

  async function elegirFoto(f: File | undefined) {
    if (!f) return;
    try {
      setFoto(await reducir(f));
    } catch {
      setAviso({ tipo: "err", texto: "No pudimos usar esa imagen." });
    }
  }

  function salir() {
    clearToken();
    qc.clear();
    router.replace("/ingresar");
  }

  return (
    <main className="app">
      <div className="top">
        <Link href="/" className="atras" aria-label="Volver">
          ‹
        </Link>
        <h1 className="disp t24">Mi perfil</h1>
      </div>
      <div className="cuerpo" style={{ gap: 16, paddingBottom: "calc(30px + var(--safe-b))" }}>
        <div className="entra" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, paddingTop: 6 }}>
          <button
            type="button"
            className="avatar"
            onClick={() => archivo.current?.click()}
            aria-label="Cambiar foto"
            style={{ width: 96, height: 96, fontSize: 32, border: "4px solid #fff", boxShadow: "0 10px 24px -12px rgba(14,42,59,.5)", cursor: "pointer", backgroundImage: foto ? `url(${foto})` : undefined, position: "relative" }}
          >
            {foto ? "" : iniciales(me.nombre)}
            <span style={{ position: "absolute", right: -2, bottom: -2, width: 32, height: 32, borderRadius: "50%", background: "#0E2A3B", border: "3px solid #fff", display: "grid", placeItems: "center" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </span>
          </button>
          <input ref={archivo} type="file" accept="image/*" hidden onChange={(e) => elegirFoto(e.target.files?.[0])} />
          {foto && (
            <button type="button" className="link" style={{ minHeight: 30, fontSize: 13 }} onClick={() => setFoto(null)}>
              Quitar foto
            </button>
          )}
          <span className="disp" style={{ fontSize: 22 }}>
            {me.nombre}
          </span>
          <span className="sub">{me.empresa_nombre}</span>
        </div>

        {aviso && <div className={`al ${aviso.tipo}`}>{aviso.texto}</div>}

        <form className="card form entra-2" style={{ padding: 18 }} onSubmit={enviar}>
          <label className="campo">
            <span>Nombre</span>
            <input className="inp" value={datos.nombre} minLength={2} maxLength={150} required autoComplete="name" onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} />
          </label>
          <label className="campo">
            <span>Correo</span>
            <input className="inp" value={me.email} readOnly disabled style={{ opacity: 0.7 }} />
          </label>
          <label className="campo">
            <span>Celular</span>
            <input className="inp" type="tel" value={datos.celular} maxLength={30} autoComplete="tel" onChange={(e) => setDatos({ ...datos, celular: e.target.value })} />
          </label>
          <label className="campo">
            <span>Apartamento</span>
            <input className="inp" value={datos.apartamento} maxLength={100} onChange={(e) => setDatos({ ...datos, apartamento: e.target.value })} />
          </label>
          <button type="submit" className="btn" disabled={!sucio || guardar.isPending}>
            {guardar.isPending ? "Guardando..." : "Guardar cambios"}
          </button>
        </form>

        <div className="card entra-3" style={{ padding: "4px 18px" }}>
          <Interruptor
            on={me.avisar_fin_ciclo}
            titulo="Aviso de fin de ciclo"
            sub="Te escribimos cuando tu ropa esté lista."
            onChange={(v) => guardar.mutate({ avisar_fin_ciclo: v })}
          />
          <div style={{ borderTop: "1px dashed #D5E3E9" }} />
          <Interruptor
            on={me.recibos_email}
            titulo="Recibos por correo"
            sub="Un comprobante por cada recarga y cada uso."
            onChange={(v) => guardar.mutate({ recibos_email: v })}
          />
        </div>

        <div className="card entra-3" style={{ padding: 18 }}>
          {clave.abierta ? (
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                setAviso(null);
                cambiar.mutate();
              }}
            >
              <span className="lbl">Cambiar contraseña</span>
              <CampoClave id="actual" valor={clave.actual} onChange={(v) => setClave({ ...clave, actual: v })} etiqueta="Contraseña actual" />
              <CampoClave id="nueva" valor={clave.nueva} onChange={(v) => setClave({ ...clave, nueva: v })} etiqueta="Nueva contraseña (mínimo 8)" auto="new-password" />
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" className="btn claro" onClick={() => setClave({ abierta: false, actual: "", nueva: "" })}>
                  Cancelar
                </button>
                <button type="submit" className="btn" disabled={clave.nueva.length < 8 || !clave.actual || cambiar.isPending}>
                  {cambiar.isPending ? "Guardando..." : "Cambiar"}
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className="btn claro" onClick={() => setClave({ ...clave, abierta: true })}>
              Cambiar contraseña
            </button>
          )}
        </div>

        <button type="button" className="btn peligro" onClick={salir}>
          Cerrar sesión
        </button>
      </div>
    </main>
  );
}
