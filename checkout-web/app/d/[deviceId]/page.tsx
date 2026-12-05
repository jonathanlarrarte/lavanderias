"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { api, ApiError } from "@/lib/api";
import { DEVICE_TIPO_LABELS, formatCentavos, formatValor } from "@/lib/format";
import type { StorefrontPlan } from "@/lib/types";

export default function StorefrontPage() {
  const params = useParams<{ deviceId: string }>();
  const deviceId = params.deviceId;
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const storefrontQuery = useQuery({
    queryKey: ["storefront", deviceId],
    queryFn: () => api.getStorefront(deviceId),
  });

  const checkoutMutation = useMutation({
    mutationFn: (planId: string) => api.startDeviceCheckout(deviceId, planId),
    onSuccess: (data) => {
      router.push(`/${data.qr_token}`);
    },
  });

  if (storefrontQuery.isLoading) {
    return (
      <Shell>
        <Card className="text-center text-[13px] text-ink-dimmer">Cargando…</Card>
      </Shell>
    );
  }

  if (storefrontQuery.isError) {
    const notFound =
      storefrontQuery.error instanceof ApiError && storefrontQuery.error.status === 404;
    return (
      <Shell>
        <Card className="text-center">
          <p className="mb-1 font-display text-[16px] font-semibold">
            {notFound ? "Dispositivo no encontrado" : "Algo salió mal"}
          </p>
          <p className="text-[13px] text-ink-dimmer">
            {notFound
              ? "Este código ya no es válido."
              : "Probá escaneando el QR de nuevo en un momento."}
          </p>
        </Card>
      </Shell>
    );
  }

  const storefront = storefrontQuery.data!;
  const deviceLabel = DEVICE_TIPO_LABELS[storefront.device_tipo];
  const offline = storefront.device_estado === "offline";

  return (
    <Shell>
      <Card>
        <div className="mb-4">
          <p className="text-[13px] text-ink-dimmer">{storefront.empresa_nombre}</p>
          <p className="font-display text-[16px] font-semibold">
            {deviceLabel}
            {storefront.device_ubicacion ? ` · ${storefront.device_ubicacion}` : ""}
          </p>
        </div>

        {offline && (
          <p className="mb-4 rounded-lg border border-danger/30 bg-danger-tint px-3 py-2 text-[12.5px] text-danger">
            Este dispositivo parece desconectado ahora mismo — el pago podría demorar en
            activarlo.
          </p>
        )}

        {storefront.planes.length === 0 ? (
          <p className="text-[13px] text-ink-dimmer">
            Este dispositivo todavía no tiene ningún plan configurado.
          </p>
        ) : (
          <div className="mb-4 flex flex-col gap-2">
            {storefront.planes.map((plan) => (
              <PlanOption
                key={plan.id}
                plan={plan}
                selected={selectedId === plan.id}
                onSelect={() => setSelectedId(plan.id)}
              />
            ))}
          </div>
        )}

        {storefront.planes.length > 0 && (
          <Button
            onClick={() => selectedId && checkoutMutation.mutate(selectedId)}
            disabled={!selectedId || checkoutMutation.isPending}
            className="w-full py-3 text-[14px]"
          >
            {checkoutMutation.isPending ? "Preparando…" : "Continuar"}
          </Button>
        )}

        {checkoutMutation.isError && (
          <p className="mt-2 text-center text-[12.5px] text-danger">
            {checkoutMutation.error instanceof ApiError
              ? checkoutMutation.error.message
              : "No se pudo iniciar el pago, probá de nuevo."}
          </p>
        )}
      </Card>
    </Shell>
  );
}

function PlanOption({
  plan,
  selected,
  onSelect,
}: {
  plan: StorefrontPlan;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      onClick={onSelect}
      className="flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors"
      style={{
        borderColor: selected ? "#a78bfa" : "rgba(255,255,255,0.1)",
        background: selected ? "rgba(167,139,250,0.10)" : "rgba(255,255,255,0.02)",
        boxShadow: selected ? "0 0 0 1px rgba(167,139,250,0.4)" : "none",
      }}
    >
      <div>
        <p className="text-[14px] font-medium text-ink">{plan.nombre}</p>
        <p className="text-[12.5px] text-ink-dimmer">{formatValor(plan.modalidad, plan.valor)}</p>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="font-display text-[16px] font-semibold text-accent">
          {formatCentavos(plan.precio_centavos)}
        </span>
        {selected && <Badge variant="accent" label="✓" />}
      </div>
    </button>
  );
}
