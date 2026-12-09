"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { CampoClave, MarcoAcceso } from "@/components/MarcoAcceso";
import { api, ApiError, setToken } from "@/lib/api";
import { useSinSesion } from "@/lib/sesion";
import type { Empresa } from "@/lib/types";

function Ingresar() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";
  useSinSesion(next);
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null);
  const [error, setError] = useState<{ texto: string; tipo: "err" | "warn" } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(empresaId?: string) {
    setError(null);
    setEnviando(true);
    try {
      const t = await api.login(email.trim(), clave, empresaId);
      setToken(t.access_token);
      router.replace(next.startsWith("/") ? next : "/");
    } catch (err) {
      if (err instanceof ApiError && err.codigo === "elegir_empresa") {
        setEmpresas((err.detalle?.empresas as Empresa[]) ?? []);
      } else if (err instanceof ApiError && err.codigo === "pendiente") {
        setError({ texto: "Tu registro todavía está pendiente: la administración debe aprobarlo. Te avisamos por correo.", tipo: "warn" });
      } else {
        setError({ texto: err instanceof ApiError ? err.message : "No pudimos iniciar sesión.", tipo: "err" });
      }
    } finally {
      setEnviando(false);
    }
  }

  if (empresas) {
    return (
      <MarcoAcceso titulo="¿En qué lavandería?" sub="Tienes cuenta en varias. Elige a cuál quieres entrar.">
        {empresas.map((e) => (
          <button key={e.id} type="button" className="btn claro" disabled={enviando} onClick={() => entrar(e.id)}>
            {e.nombre}
          </button>
        ))}
        <button type="button" className="link" onClick={() => setEmpresas(null)}>
          Volver
        </button>
      </MarcoAcceso>
    );
  }

  return (
    <MarcoAcceso titulo="Lava sin monedas" sub="Entra a tu wallet de lavandería.">
      <form
        className="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          entrar();
        }}
      >
        <label className="campo" htmlFor="email">
          <span>Email</span>
          <input id="email" className="inp" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <CampoClave id="clave" valor={clave} onChange={setClave} />
        {error && <div className={`al ${error.tipo}`}>{error.texto}</div>}
        <button className="btn" type="submit" disabled={enviando}>
          {enviando ? "Entrando..." : "Entrar"}
        </button>
      </form>
      <Link href="/olvide" className="link">
        Olvidé mi contraseña
      </Link>
      <div className="card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
        <span className="grow sub" style={{ flex: 1 }}>
          ¿Primera vez en SpinPay?
        </span>
        <Link href="/registro" className="link" style={{ minHeight: 0 }}>
          Crear cuenta →
        </Link>
      </div>
    </MarcoAcceso>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Ingresar />
    </Suspense>
  );
}
