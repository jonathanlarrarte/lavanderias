"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { SUBSCRIPTION_ESTADO_BADGE, SUBSCRIPTION_ESTADO_LABELS } from "@/lib/format";

export function SubscriptionBadge({ empresaId }: { empresaId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["companies", empresaId, "subscription"],
    queryFn: () => api.getCompanySubscription(empresaId),
  });

  if (isLoading) return <span className="muted small">…</span>;
  if (!data) return <span className="bd bd-o">Sin suscripción</span>;
  return (
    <span className={`bd ${SUBSCRIPTION_ESTADO_BADGE[data.estado]}`}>
      {SUBSCRIPTION_ESTADO_LABELS[data.estado]}
    </span>
  );
}
