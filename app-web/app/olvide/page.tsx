"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { MarcoAcceso } from "@/components/MarcoAcceso";
import { api, ApiError } from "@/lib/api";

export default function Olvide() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      setMsg((await api.olvido(email.trim())).mensaje);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  if (msg) {
    return (
      <MarcoAcceso titulo="Revisa tu correo" sub={msg} estado="done">
        <div className="al info">Si no lo ves en unos minutos, busca en spam o promociones. El enlace vence en 1 hora.</div>
        <Link href="/ingresar" className="btn">
          Volver a ingresar
        </Link>
      </MarcoAcceso>
    );
  }
  return (
    <MarcoAcceso titulo="¿Olvidaste tu contraseña?" sub="Te enviamos un enlace para elegir una nueva.">
      <form className="form" onSubmit={enviar}>
        <label className="campo" htmlFor="email">
          <span>Email de tu cuenta</span>
          <input id="email" className="inp" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        {error && <div className="al err">{error}</div>}
        <button className="btn" type="submit" disabled={enviando}>
          {enviando ? "Enviando..." : "Enviar enlace"}
        </button>
      </form>
      <Link href="/ingresar" className="link">
        Volver
      </Link>
    </MarcoAcceso>
  );
}
