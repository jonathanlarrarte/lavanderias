import { Maquina, type EstadoAnim } from "@/components/Maquina";

export { CampoClave } from "@/components/CampoClave";

/** Marco de las pantallas sin sesión: marca, máquina animada y título. */
export function MarcoAcceso({
  titulo,
  sub,
  estado = "free",
  tipo = "lavadora",
  children,
}: {
  titulo: string;
  sub?: React.ReactNode;
  estado?: EstadoAnim;
  tipo?: "lavadora" | "secadora";
  children: React.ReactNode;
}) {
  return (
    <main className="app">
      <div style={{ padding: "22px 20px 0", display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 34, height: 34, borderRadius: 11, background: "#0B6A88", display: "grid", placeItems: "center" }} aria-hidden="true">
          <span style={{ width: 16, height: 16, borderRadius: "50%", border: "3px solid #fff", boxShadow: "inset 0 0 0 3px #3BD0E3" }} />
        </span>
        <span className="disp" style={{ fontSize: 22 }}>
          SpinPay
        </span>
      </div>
      <div className="cuerpo" style={{ paddingBottom: 32 }}>
        <div className="entra" style={{ display: "flex", justifyContent: "center", padding: "26px 0 8px" }}>
          <div style={{ padding: 22, borderRadius: "50%", background: tipo === "secadora" ? "var(--warm)" : "var(--soft)" }}>
            <Maquina tipo={tipo} estado={estado} ancho={86} />
          </div>
        </div>
        <h1 className="disp t30 entra-2" style={{ textAlign: "center", marginTop: 14 }}>
          {titulo}
        </h1>
        {sub && (
          <p className="sub entra-2" style={{ textAlign: "center", margin: "8px 0 0", lineHeight: 1.5 }}>
            {sub}
          </p>
        )}
        <div className="entra-3" style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 14 }}>
          {children}
        </div>
      </div>
    </main>
  );
}
