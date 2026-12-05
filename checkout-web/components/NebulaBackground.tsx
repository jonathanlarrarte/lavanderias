// Fondo decorativo fijo — vive una sola vez en el layout raíz para no
// reiniciar la animación en cada navegación. Mismo componente que
// panel-admin, para que la marca se sienta igual en las dos superficies.
export function NebulaBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div
        className="absolute -left-[100px] -top-[180px] h-[560px] w-[560px] rounded-full blur-[60px]"
        style={{
          background: "radial-gradient(circle, rgba(167,139,250,0.35), transparent 70%)",
          animation: "nebula-drift-1 22s ease-in-out infinite",
        }}
      />
      <div
        className="absolute -bottom-[220px] -right-[120px] h-[620px] w-[620px] rounded-full blur-[70px]"
        style={{
          background: "radial-gradient(circle, rgba(56,189,248,0.28), transparent 70%)",
          animation: "nebula-drift-2 26s ease-in-out infinite",
        }}
      />
      <div
        className="absolute left-[45%] top-[35%] h-[420px] w-[420px] rounded-full blur-[80px]"
        style={{
          background: "radial-gradient(circle, rgba(236,72,153,0.18), transparent 70%)",
          animation: "nebula-drift-1 30s ease-in-out infinite reverse",
        }}
      />
    </div>
  );
}
