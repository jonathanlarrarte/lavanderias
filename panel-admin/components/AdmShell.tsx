"use client";

import { AdmSidebar } from "@/components/AdmSidebar";
import { useTheme } from "@/lib/theme";

export function AdmShell({ children }: { children: React.ReactNode }) {
  const [theme, toggleTheme] = useTheme();

  return (
    <div className="adm" data-theme={theme} style={{ minHeight: "100vh" }}>
      <AdmSidebar theme={theme} onToggleTheme={toggleTheme} />
      <main className="main">{children}</main>
    </div>
  );
}
