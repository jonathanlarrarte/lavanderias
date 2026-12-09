"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav() {
  const ruta = usePathname();
  const inicio = ruta === "/";
  const wallet = ruta.startsWith("/wallet");
  return (
    <nav className="nav" aria-label="Navegación">
      <Link href="/" className={inicio ? "on" : ""} aria-current={inicio ? "page" : undefined}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="4" fill={inicio ? "currentColor" : "none"} />
          <circle cx="12" cy="13" r="4.2" stroke={inicio ? "#fff" : "currentColor"} />
          <path d="M8 6.5h3" stroke={inicio ? "#fff" : "currentColor"} />
        </svg>
        Máquinas
      </Link>
      <Link href="/escanear" className="scan" aria-label="Escanear máquina">
        <i />
        <i />
        <i />
        <i />
      </Link>
      <Link href="/wallet" className={wallet ? "on" : ""} aria-current={wallet ? "page" : undefined}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="6" width="18" height="14" rx="4" fill={wallet ? "currentColor" : "none"} />
          <path d="M6 6l9-3 1.5 3" />
          <circle cx="16.5" cy="13" r="1.6" fill={wallet ? "#fff" : "currentColor"} stroke="none" />
        </svg>
        Wallet
      </Link>
    </nav>
  );
}
