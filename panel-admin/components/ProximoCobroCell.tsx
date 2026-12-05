"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

export function ProximoCobroCell({ empresaId }: { empresaId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["companies", empresaId, "subscription"],
    queryFn: () => api.getCompanySubscription(empresaId),
  });

  if (isLoading) return <span className="muted">…</span>;
  if (!data || data.estado !== "activa") return <span className="muted">—</span>;
  return <span className="muted">{formatDateTime(data.proximo_cobro_at)}</span>;
}
