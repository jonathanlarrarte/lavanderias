"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiHealthCheck } from "@/lib/api";
import { clearToken, getUserClaims } from "@/lib/auth";
import type { Theme } from "@/lib/theme";

const ICONS = {
  dashboard: (
    <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />
  ),
  devices: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  companies: (
    <path d="M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M14 9h5a1 1 0 0 1 1 1v11M2 21h20M8 8h2M8 12h2M8 16h2" />
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.7 2.8 2.4 3 5.2" />
    </>
  ),
  lab: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />,
  docs: (
    <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11" />
  ),
};

const SUPER_ADMIN_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: ICONS.dashboard },
  { href: "/devices", label: "Dispositivos", icon: ICONS.devices },
  { href: "/companies", label: "Empresas", icon: ICONS.companies },
  { href: "/lab", label: "Lab", icon: ICONS.lab },
  { href: "/docs", label: "Documentación", icon: ICONS.docs },
];

// empresa_admin/operador solo ven su propio portal — nunca la lista de
// otras empresas, ni Lab, ni la doc técnica de la plataforma.
const EMPRESA_NAV = [
  { href: "/mi-empresa", label: "Mi empresa", icon: ICONS.companies },
  { href: "/usuarios", label: "Usuarios", icon: ICONS.users },
];

const ROLE_LABELS: Record<string, { badge: string; label: string }> = {
  super_admin: { badge: "SA", label: "Super admin" },
  empresa_admin: { badge: "EA", label: "Admin de empresa" },
  operador: { badge: "OP", label: "Operador" },
};

export function AdmSidebar({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const claims = getUserClaims();
  const navItems = claims?.rol === "super_admin" ? SUPER_ADMIN_NAV : EMPRESA_NAV;
  const roleInfo = claims ? ROLE_LABELS[claims.rol] : ROLE_LABELS.super_admin;

  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: apiHealthCheck,
    refetchInterval: 20_000,
    retry: false,
  });
  const operativo = healthQuery.data === true;
  const estadoLabel = healthQuery.isLoading
    ? "Verificando..."
    : operativo
      ? "Operativa"
      : "Sin conexión";

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  return (
    <aside className="side">
      <div className="brand">
        <div className="logo" role="img" aria-label="Logo SpinPay" />
        SpinPay
      </div>

      <nav className="nav" aria-label="Principal">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={active ? "on" : ""} aria-current={active ? "page" : undefined}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {item.icon}
              </svg>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="side-foot">
        <div className="row" style={{ justifyContent: "space-between", padding: "0 8px" }}>
          <span className="eyebrow">Tema</span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>

        <div className="sys">
          <div className="eyebrow">Estado de la API</div>
          <div className={`conn ${operativo ? "ok" : ""}`} style={{ marginTop: 8, fontWeight: 600 }}>
            <span className={`dot ${operativo ? "dot-ok" : "dot-e"}`} />
            {estadoLabel}
          </div>
        </div>

        <div className="user">
          <div className="avatar" role="img" aria-label={roleInfo.label}>
            {roleInfo.badge}
          </div>
          <div>
            <div className="strong">{roleInfo.label}</div>
            <span className="bd bd-a" style={{ marginTop: 2 }}>
              {roleInfo.badge}
            </span>
          </div>
          <button type="button" className="linkbtn" onClick={handleLogout}>
            Salir
          </button>
        </div>
      </div>
    </aside>
  );
}
