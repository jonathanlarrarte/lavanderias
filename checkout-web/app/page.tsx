import { Shell } from "@/components/Shell";
import { Card } from "@/components/ui/Card";

export default function RootPage() {
  return (
    <Shell>
      <Card className="text-center">
        <p className="text-[13px] text-ink-dimmer">
          Escaneá el código QR que muestra el dispositivo para pagar tu sesión.
        </p>
      </Card>
    </Shell>
  );
}
