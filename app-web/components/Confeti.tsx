const COLORES = ["#3BD0E3", "#FF7A59", "#F2B134", "#22B07D", "#8B6CFF", "#0B6A88"];

/** Lluvia de confeti en CSS (celebraciones: recarga aprobada, ciclo listo). */
export function Confeti({ n = 36 }: { n?: number }) {
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 50 }}>
      {Array.from({ length: n }, (_, i) => {
        const izq = (i * 37) % 100;
        const dur = 2.6 + ((i * 7) % 10) / 6;
        const del = ((i * 13) % 20) / 10;
        const ancho = 6 + (i % 3) * 2;
        return (
          <span
            key={i}
            style={{
              position: "absolute", top: -20, left: `${izq}%`, width: ancho, height: i % 4 === 0 ? ancho : ancho / 2,
              borderRadius: i % 4 === 0 ? "50%" : 2, background: COLORES[i % COLORES.length],
              animation: `confeti ${dur}s ${del}s cubic-bezier(.3,.6,.6,1) forwards`,
            }}
          />
        );
      })}
    </div>
  );
}
