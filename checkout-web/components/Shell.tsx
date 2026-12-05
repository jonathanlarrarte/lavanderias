function Wordmark() {
  return (
    <div className="mb-6 flex items-center justify-center gap-2">
      <span
        className="flex h-6 w-6 items-center justify-center rounded-md bg-accent-tint"
        style={{ boxShadow: "0 0 14px rgba(167,139,250,0.35)" }}
      >
        <span className="h-2.5 w-2.5 rounded-sm bg-accent" />
      </span>
      <span className="font-display text-[15px] font-semibold tracking-tight">QR Pagos</span>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-[380px]">
        <Wordmark />
        {children}
      </div>
    </main>
  );
}
