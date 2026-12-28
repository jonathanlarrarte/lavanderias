"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { CampoClave, MarcoAcceso } from "@/components/MarcoAcceso";
import { api, ApiError } from "@/lib/api";
import { primerNombre } from "@/lib/format";
import { useSinSesion } from "@/lib/sesion";

export default function Registro() {
  useSinSesion();
  const empresas = useQuery({ queryKey: ["empresas"], queryFn: api.empresas });
  const [f, setF] = useState({ empresa_id: "", nombre: "", email: "", celular: "", apartamento: "" });
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!f.empresa_id) return setError("Elige tu lavandería.");
    if (clave.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (clave !== clave2) return setError("Las contraseñas no coinciden. Escríbelas de nuevo.");
    setEnviando(true);
    try {
      await api.registro({
        ...f,
        nombre: f.nombre.trim(),
        email: f.email.trim(),
        celular: f.celular.trim() || null,
        apartamento: f.apartamento.trim() || null,
        password: clave,
      });
      setListo(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos registrarte.");
    } finally {
      setEnviando(false);
    }
  }

  if (listo) {
    const empresa = empresas.data?.find((x) => x.id === f.empresa_id)?.nombre;
    return (
      <MarcoAcceso
        titulo={`¡Listo, ${primerNombre(f.nombre)}!`}
        sub={
          <>
            Tu registro quedó <b>pendiente de aprobación</b>
            {empresa ? ` por la administración de ${empresa}` : ""}. Te avisamos por correo apenas puedas entrar.
          </>
        }
      >
        <span className="pill ambar vivo" style={{ alignSelf: "center" }}>
          Pendiente de aprobación
        </span>
        <Link href="/ingresar" className="btn">
          Volver al inicio
        </Link>
      </MarcoAcceso>
    );
  }

  return (
    <MarcoAcceso titulo="Crea tu cuenta" sub="La administración de tu edificio la aprueba y listo." estado="busy">
      <form className="form" onSubmit={enviar}>
        <label className="campo" htmlFor="empresa">
          <span>Tu lavandería</span>
          <select id="empresa" className="inp" value={f.empresa_id} onChange={set("empresa_id")} required>
            <option value="">{empresas.isLoading ? "Cargando..." : "Elige tu edificio o conjunto"}</option>
            {empresas.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </label>
        {empresas.data?.length === 0 && <div className="al info">Por ahora ninguna lavandería tiene el registro abierto.</div>}
        <label className="campo" htmlFor="nombre">
          <span>Nombre completo</span>
          <input id="nombre" className="inp" autoComplete="name" value={f.nombre} onChange={set("nombre")} required minLength={2} />
        </label>
        <label className="campo" htmlFor="email">
          <span>Email</span>
          <input id="email" className="inp" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={set("email")} required />
        </label>
        <div style={{ display: "flex", gap: 10 }}>
          <label className="campo" htmlFor="cel" style={{ flex: 1, minWidth: 0 }}>
            <span>Celular</span>
            <input id="cel" className="inp" type="tel" inputMode="tel" autoComplete="tel" value={f.celular} onChange={set("celular")} />
          </label>
          <label className="campo" htmlFor="apto" style={{ flex: 1, minWidth: 0 }}>
            <span>Apartamento</span>
            <input id="apto" className="inp" placeholder="Torre 2 · 704" value={f.apartamento} onChange={set("apartamento")} />
          </label>
        </div>
        <CampoClave id="clave" etiqueta="Contraseña (mínimo 8)" auto="new-password" valor={clave} onChange={setClave} />
        <CampoClave id="clave2" etiqueta="Repite la contraseña" auto="new-password" valor={clave2} onChange={setClave2} />
        {clave2.length > 0 && clave !== clave2 && (
          <span role="status" style={{ font: "600 13px var(--f-body)", color: "#B42318", marginTop: -6 }}>
            Las contraseñas no coinciden
          </span>
        )}
        {error && <div className="al err">{error}</div>}
        <button className="btn" type="submit" disabled={enviando}>
          {enviando ? "Enviando..." : "Crear cuenta"}
        </button>
      </form>
      <Link href="/ingresar" className="link">
        Ya tengo cuenta
      </Link>
    </MarcoAcceso>
  );
}
