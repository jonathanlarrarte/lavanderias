"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { api, ApiError } from "@/lib/api";
import { getUserClaims, setToken } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

export default function LoginPage() {
  const router = useRouter();
  const [theme, toggleTheme] = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { access_token } = await api.login(email, password);
      setToken(access_token);
      const claims = getUserClaims();
      router.push(claims?.rol === "super_admin" ? "/dashboard" : "/mi-empresa");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo conectar con la API");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="adm" data-theme={theme} style={{ minHeight: "100vh" }}>
      <section className="lg-art">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="brand" style={{ padding: 0 }}>
            <div className="logo" role="img" aria-label="Logo QR Pagos" />
            QR Pagos
          </div>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 28, padding: "16px 0" }}>
          <svg className="mc" viewBox="0 -8 100 128" width="130" height="166" aria-hidden="true">
            <g className="shake">
              <rect className="body" x="6" y="4" width="88" height="112" rx="14" />
              <path className="panel" d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" />
              <circle className="dial" cx="23" cy="17" r="6" />
              <rect className="slot" x="36" y="13" width="26" height="8" rx="4" />
              <circle className="led pulse an" cx="78" cy="17" r="3.5" />
              <circle className="ring" cx="50" cy="75" r="32" />
              <circle className="glass" cx="50" cy="75" r="25" />
              <g className="spin an">
                <circle cx="50" cy="75" r="22" fill="none" />
                <circle className="c1" cx="41" cy="69" r="7" />
                <circle className="c2" cx="58" cy="81" r="8" />
                <circle className="c3" cx="55" cy="65" r="5" />
              </g>
              <circle className="bub rise an" cx="42" cy="90" r="2.4" />
              <circle className="bub rise an" cx="52" cy="92" r="1.8" style={{ animationDelay: ".8s" }} />
              <circle className="bub rise an" cx="60" cy="90" r="2.2" style={{ animationDelay: "1.5s" }} />
              <path className="shine" d="M34 66a18 18 0 0 1 10-11" />
            </g>
          </svg>
          <svg className="mc dry" viewBox="0 -8 100 128" width="130" height="166" aria-hidden="true">
            <g className="shake">
              <rect className="body" x="6" y="4" width="88" height="112" rx="14" />
              <path className="panel" d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" />
              <circle className="dial" cx="23" cy="17" r="6" />
              <path className="heat" d="M36 17q3.5-5 7 0t7 0t7 0" />
              <circle className="led pulse an" cx="78" cy="17" r="3.5" />
              <circle className="ring" cx="50" cy="75" r="32" />
              <circle className="glass" cx="50" cy="75" r="25" />
              <g className="spin an">
                <circle cx="50" cy="75" r="22" fill="none" />
                <circle className="c1" cx="41" cy="69" r="7" />
                <circle className="c2" cx="58" cy="81" r="8" />
                <circle className="c3" cx="55" cy="65" r="5" />
              </g>
              <path className="shine" d="M34 66a18 18 0 0 1 10-11" />
            </g>
            <circle className="puff steam an" cx="38" cy="0" r="3.5" />
            <circle className="puff steam an" cx="62" cy="0" r="3.5" style={{ animationDelay: "1.3s" }} />
          </svg>
          <svg className="mc" viewBox="0 -8 100 128" width="130" height="166" aria-hidden="true">
            <g className="float an">
              <rect className="body" x="6" y="4" width="88" height="112" rx="14" />
              <path className="panel" d="M6 18a14 14 0 0 1 14-14h60a14 14 0 0 1 14 14v12H6z" />
              <circle className="dial" cx="23" cy="17" r="6" />
              <rect className="slot" x="36" y="13" width="26" height="8" rx="4" />
              <circle className="led" cx="78" cy="17" r="3.5" />
              <circle className="ring" cx="50" cy="75" r="32" />
              <circle className="glass" cx="50" cy="75" r="25" />
              <g>
                <circle className="c1" cx="41" cy="69" r="7" />
                <circle className="c2" cx="58" cy="81" r="8" />
                <circle className="c3" cx="55" cy="65" r="5" />
              </g>
              <path className="shine" d="M34 66a18 18 0 0 1 10-11" />
            </g>
          </svg>
        </div>

        <div>
          <h2 style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-.8px", lineHeight: 1.15, maxWidth: 420 }}>
            Cobros por QR para tus máquinas
          </h2>
          <p className="muted" style={{ marginTop: 12, maxWidth: 420, fontSize: 16 }}>
            Vinculá tus dispositivos, mirá tus ingresos y controlá cada máquina desde un solo panel.
          </p>
        </div>
      </section>

      <section className="lg-form">
        <form className="lg-card" aria-labelledby="t-ingresar" onSubmit={handleSubmit}>
          <div>
            <h1 id="t-ingresar" style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-.5px" }}>
              Ingresar
            </h1>
            <p className="muted" style={{ marginTop: 6 }}>
              Usá el correo y la contraseña de tu cuenta.
            </p>
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="email">
              Correo electrónico
            </label>
            <input
              id="email"
              className="inp"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@empresa.com"
              autoComplete="username"
              style={{ minHeight: 52 }}
            />
          </div>

          <div className="fld">
            <label className="lbl" htmlFor="pass">
              Contraseña
            </label>
            <input
              id="pass"
              className="inp"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña"
              autoComplete="current-password"
              style={{ minHeight: 52 }}
            />
          </div>

          {error && (
            <div className="al al-e" role="alert">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-p btn-lg btn-block" disabled={loading}>
            {loading ? "Ingresando..." : "Ingresar"}
          </button>
        </form>
      </section>
    </div>
  );
}
