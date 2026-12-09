/** Agua con olas y burbujas que llena la tarjeta de saldo (función `liquid`
 * del diseño). `nivel` en % de alto. */
export function Liquido({ nivel }: { nivel: number }) {
  const ola = (op: number, dur: number, rev = false) => (
    <svg
      viewBox="0 0 800 20"
      preserveAspectRatio="none"
      style={{ position: "absolute", left: 0, top: -19, width: "200%", height: 20, opacity: op, animation: `wave ${dur}s linear infinite${rev ? " reverse" : ""}` }}
    >
      <path d="M0 10 Q50 0 100 10 T200 10 T300 10 T400 10 T500 10 T600 10 T700 10 T800 10 V20 H0z" fill="#1FB6C9" />
    </svg>
  );
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${nivel}%`, transition: "height 1.4s cubic-bezier(.2,.8,.2,1)", zIndex: 1 }}>
      {ola(0.45, 9, true)}
      {ola(1, 6)}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(#1FB6C9,#0B6A88)" }} />
      {[10, 27, 44, 62, 80, 91].map((l, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            bottom: 8,
            left: `${l}%`,
            width: 4 + (i % 3) * 2,
            height: 4 + (i % 3) * 2,
            borderRadius: "50%",
            border: "1.5px solid rgba(255,255,255,.75)",
            animation: `bub ${3.2 + (i % 3) * 0.8}s ease-in ${i * 0.6}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

/** Nivel del agua según el saldo: lleno a partir de $100.000. */
export const nivelDe = (centavos: number) => 14 + 44 * Math.min(1, Math.max(0, centavos / 100) / 100000);
