"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { api, ApiError } from "@/lib/api";
import { DEVICE_TIPO_LABELS, formatCentavos, formatCountdown, formatValor } from "@/lib/format";

function useCountdown(expiraAt: string | undefined): number {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!expiraAt) return;
    const tick = () => {
      const diff = Math.round((new Date(expiraAt).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, diff));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiraAt]);

  return secondsLeft;
}

export default function CheckoutPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const queryClient = useQueryClient();

  const checkoutQuery = useQuery({
    queryKey: ["checkout", token],
    queryFn: () => api.getCheckout(token),
    refetchInterval: 5_000, // por si el código vence del lado del servidor mientras el cliente mira
  });

  const payMutation = useMutation({
    mutationFn: () => api.payCheckout(token),
    onSuccess: (data) => {
      if (data.redirect_url) {
        window.location.href = data.redirect_url;
        return;
      }
      queryClient.setQueryData(["checkout", token], data);
    },
  });

  const secondsLeft = useCountdown(checkoutQuery.data?.expira_at);

  if (checkoutQuery.isLoading) {
    return (
      <Shell>
        <Card className="text-center text-[13px] text-ink-dimmer">Cargando…</Card>
      </Shell>
    );
  }

  if (checkoutQuery.isError) {
    const notFound = checkoutQuery.error instanceof ApiError && checkoutQuery.error.status === 404;
    return (
      <Shell>
        <Card className="text-center">
          <p className="mb-1 font-display text-[16px] font-semibold">
            {notFound ? "Código no encontrado" : "Algo salió mal"}
          </p>
          <p className="text-[13px] text-ink-dimmer">
            {notFound
              ? "Este QR ya no es válido — volvé al dispositivo para generar uno nuevo."
              : "Probá escaneando el QR de nuevo en un momento."}
          </p>
        </Card>
      </Shell>
    );
  }

  const checkout = checkoutQuery.data!;
  const deviceLabel = DEVICE_TIPO_LABELS[checkout.device_tipo];

  if (checkout.estado === "pagado") {
    return (
      <Shell>
        <Card className="text-center">
          <div className="mb-3 flex justify-center">
            <Badge variant="accent" label="Pago confirmado" />
          </div>
          <p className="mb-1 font-display text-[18px] font-semibold">¡Listo!</p>
          <p className="text-[13px] text-ink-dimmer">
            El dispositivo ya recibió la confirmación — {deviceLabel.toLowerCase()} activándose,
            disfrutá.
          </p>
        </Card>
      </Shell>
    );
  }

  if (checkout.estado === "expirado" || (checkout.estado === "pendiente" && secondsLeft === 0)) {
    return (
      <Shell>
        <Card className="text-center">
          <div className="mb-3 flex justify-center">
            <Badge variant="outline" label="Código vencido" />
          </div>
          <p className="mb-1 font-display text-[16px] font-semibold">Este código ya venció</p>
          <p className="text-[13px] text-ink-dimmer">
            Volvé al dispositivo y escaneá el QR nuevo que va a mostrar.
          </p>
        </Card>
      </Shell>
    );
  }

  if (checkout.estado !== "pendiente") {
    return (
      <Shell>
        <Card className="text-center">
          <p className="mb-1 font-display text-[16px] font-semibold">Sesión ya utilizada</p>
          <p className="text-[13px] text-ink-dimmer">Este código ya no está disponible para pago.</p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-[13px] text-ink-dimmer">{checkout.empresa_nombre}</p>
            <p className="font-display text-[15px] font-semibold">
              {deviceLabel}
              {checkout.device_ubicacion ? ` · ${checkout.device_ubicacion}` : ""}
            </p>
          </div>
          <Badge variant="neutral" label={formatCountdown(secondsLeft)} />
        </div>

        <div className="mb-5 rounded-xl border border-white/[0.06] bg-page/60 p-4 text-center">
          <p className="mb-1 text-[13px] text-ink-dimmer">{checkout.plan_nombre}</p>
          <p
            className="font-display text-[32px] font-bold text-accent"
            style={{ textShadow: "0 0 24px rgba(167,139,250,0.4)" }}
          >
            {formatCentavos(checkout.precio_centavos)}
          </p>
          <p className="text-[13px] text-ink-dim">{formatValor(checkout.modalidad, checkout.valor)}</p>
        </div>

        <Button
          onClick={() => payMutation.mutate()}
          disabled={payMutation.isPending}
          className="w-full py-3 text-[14px]"
        >
          {payMutation.isPending ? "Confirmando…" : "Pagar"}
        </Button>

        {payMutation.isError && (
          <p className="mt-2 text-center text-[12.5px] text-danger">
            {payMutation.error instanceof ApiError
              ? payMutation.error.message
              : "No se pudo confirmar el pago, probá de nuevo."}
          </p>
        )}

        <p className="mt-3 text-center text-[11.5px] text-ink-faint">
          Modo pruebas — pasarela real (Efí Pay) en ambiente de pruebas, sin cobros de verdad.
        </p>
      </Card>
    </Shell>
  );
}
