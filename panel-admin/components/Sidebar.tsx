"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { apiHealthCheck } from "@/lib/api";
import { clearToken, getUserClaims } from "@/lib/auth";

const SUPER_ADMIN_NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/devices", label: "Dispositivos" },
  { href: "/companies", label: "Empresas & Licencias" },
  { href: "/lab", label: "Lab" },
  { href: "/docs", label: "Documentación" },
];

// empresa_admin/operador solo ven su propio portal — nunca la lista de
// otras empresas, ni Lab, ni la doc técnica de la plataforma.
const EMPRESA_NAV = [
  { href: "/mi-empresa", label: "Mi empresa" },
  { href: "/usuarios", label: "Usuarios" },
];

const ROLE_LABELS: Record<string, { badge: string; role: string }> = {
  super_admin: { badge: "SA", role: "Super Admin · acceso total" },
  empresa_admin: { badge: "EA", role: "Admin de empresa" },
  operador: { badge: "OP", role: "Operador" },
};

export function Sidebar() {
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
      ? "Operativo"
      : "Sin conexión";

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  return (
    <div
      className="flex w-[240px] shrink-0 flex-col border-r border-white/[0.08] bg-white/[0.03] p-[22px_16px] backdrop-blur-2xl"
      style={{ boxShadow: "8px 0 40px rgba(0,0,0,0.35)" }}
    >
      <div className="flex items-center gap-2.5 px-2 pb-[26px] pt-1">
        <div
          className="h-[30px] w-[30px] rounded-[9px]"
          style={{
            background: "linear-gradient(135deg, #a78bfa, #38bdf8)",
            boxShadow: "0 0 22px rgba(167,139,250,0.65), 0 4px 14px rgba(0,0,0,0.4)",
          }}
        />
        <div className="font-display text-sm font-bold tracking-[0.01em]">SpinPay</div>
      </div>

      <div className="flex flex-col gap-1">
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2.5 rounded-[10px] px-[13px] py-[11px] text-[13.5px] font-medium"
              style={{
                color: active ? "#eceafc" : "rgba(236,234,252,0.55)",
                background: active ? "rgba(167,139,250,0.12)" : "transparent",
                boxShadow: active
                  ? "inset 0 0 0 1px rgba(167,139,250,0.27), 0 0 16px rgba(167,139,250,0.13)"
                  : "none",
              }}
            >
              <div
                className="h-[7px] w-[7px] rounded-[3px]"
                style={{
                  background: active ? "#a78bfa" : "rgba(236,234,252,0.25)",
                  boxShadow: active ? "0 0 8px #a78bfa" : "none",
                }}
              />
              {item.label}
            </Link>
          );
        })}
      </div>

      <div
        className="mt-auto rounded-[14px] border border-white/[0.08] bg-white/[0.04] p-[14px]"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3)" }}
      >
        <div className="mb-1.5 text-[11px] uppercase tracking-[0.07em] text-ink-faint">
          Estado del sistema
        </div>
        <div className="flex items-center gap-2 font-display text-[13px] font-semibold text-accent">
          <div
            className="h-2 w-2 rounded-full bg-accent"
            style={{
              boxShadow: "0 0 10px #a78bfa",
              animation: operativo ? "pulse-glow 2.2s infinite" : "none",
              opacity: operativo ? undefined : 0.4,
            }}
          />
          {estadoLabel}
        </div>
      </div>

      <div className="flex items-center gap-2.5 px-1 pb-0.5 pt-4">
        <div
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-page"
          style={{ background: "linear-gradient(135deg, #a78bfa, #38bdf8)" }}
        >
          {roleInfo.badge}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold">{roleInfo.role}</div>
        </div>
        <button
          onClick={handleLogout}
          className="shrink-0 cursor-pointer text-[11px] text-ink-faint hover:text-ink-dim"
        >
          Salir
        </button>
      </div>
    </div>
  );
}
