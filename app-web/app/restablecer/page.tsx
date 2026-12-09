"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";
import { CampoClave, MarcoAcceso } from "@/components/MarcoAcceso";
import { api, ApiError, setToken } from "@/lib/api";
import { primerNombre } from "@/lib/format";

function Restablecer() {
  const router = useRouter();
  const t = useSearchParams().get("t") ?? "";
  const enlace = useQuery({ queryKey: ["enlace", t], queryFn: () => api.enlace(t), enabled: t.length >= 20, retry: false });
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (clave !== clave2) return setError("Las contraseñas no coinciden.");
    setEnviando(true);
    try {
      const tok = await api.restablecer(t, clave);
      setToken(tok.access_token);
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos guardar la contraseña.");
      setEnviando(false);
    }
  }

  if (t.length < 20 || enlace.isError) {
    return (
      <MarcoAcceso titulo="Este enlace ya no sirve" sub="Se usó o venció. Pide uno nuevo y te llega en un minuto." estado="offline">
        <Link href="/olvide" className="btn">
          Pedir un enlace nuevo
        </Link>
        <Link href="/ingresar" className="link">
          Ir a ingresar
        </Link>
      </MarcoAcceso>
    );
  }
  if (!enlace.data) {
    return (
      <MarcoAcceso titulo="Un momento..." estado="busy">
        <div className="esqueleto" style={{ height: 54 }} />
      </MarcoAcceso>
    );
  }
  const bienvenida = enlace.data.proposito === "bienvenida";
  return (
    <MarcoAcceso
      titulo={bienvenida ? `¡Hola, ${primerNombre(enlace.data.nombre)}!` : "Elige tu nueva contraseña"}
      sub={
        bienvenida ? (
          <>
            Crea tu contraseña para entrar a la lavandería de <b>{enlace.data.empresa_nombre}</b>.
          </>
        ) : (
          <>
            Para <b>{enlace.data.email}</b> en {enlace.data.empresa_nombre}.
          </>
        )
      }
      estado={bienvenida ? "busy" : "free"}
    >
      <form className="form" onSubmit={enviar}>
        <CampoClave id="c1" etiqueta="Nueva contraseña (mínimo 8)" auto="new-password" valor={clave} onChange={setClave} />
        <CampoClave id="c2" etiqueta="Repítela" auto="new-password" valor={clave2} onChange={setClave2} />
        {error && <div className="al err">{error}</div>}
        <button className="btn" type="submit" disabled={enviando}>
          {enviando ? "Guardando..." : bienvenida ? "Crear contraseña y entrar" : "Guardar y entrar"}
        </button>
      </form>
    </MarcoAcceso>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Restablecer />
    </Suspense>
  );
}
