"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { iniciales } from "@/lib/format";
import type { Me } from "@/lib/types";

const CLAVE_FOTO = "spinpay_foto";

/** La foto de perfil vive solo en este dispositivo (ver /perfil). */
export function useFoto(): [string | null, (f: string | null) => void] {
  const [foto, setFoto] = useState<string | null>(null);
  useEffect(() => setFoto(window.localStorage.getItem(CLAVE_FOTO)), []);
  function guardar(f: string | null) {
    if (f) window.localStorage.setItem(CLAVE_FOTO, f);
    else window.localStorage.removeItem(CLAVE_FOTO);
    setFoto(f);
  }
  return [foto, guardar];
}

export function Cabecera({ me, titulo }: { me?: Me; titulo: string }) {
  const [foto] = useFoto();
  return (
    <div style={{ padding: "22px 20px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span className="sub" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {me?.empresa_nombre ?? " "}
        </span>
        <h1 className="disp t30">{titulo}</h1>
      </div>
      <Link href="/perfil" className="avatar" aria-label="Mi perfil" style={{ width: 44, height: 44, fontSize: 15, backgroundImage: foto ? `url(${foto})` : undefined }}>
        {foto ? "" : me ? iniciales(me.nombre) : ""}
      </Link>
    </div>
  );
}
