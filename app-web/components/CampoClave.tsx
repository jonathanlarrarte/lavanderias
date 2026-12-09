"use client";

import { useState } from "react";

export function CampoClave({
  valor,
  onChange,
  etiqueta = "Contraseña",
  auto = "current-password",
  id,
}: {
  valor: string;
  onChange: (v: string) => void;
  etiqueta?: string;
  auto?: string;
  id: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <label className="campo" htmlFor={id}>
      <span>{etiqueta}</span>
      <div className="ojo">
        <input
          id={id}
          className="inp"
          type={ver ? "text" : "password"}
          autoComplete={auto}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={auto === "new-password" ? 8 : undefined}
        />
        <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}>
          {ver ? "Ocultar" : "Ver"}
        </button>
      </div>
    </label>
  );
}
