export type TagVariant = "accent" | "neutral" | "outline";

const VARIANT_COLORS: Record<TagVariant, { color: string; bg: string }> = {
  accent: { color: "#a78bfa", bg: "rgba(167,139,250,0.12)" },
  neutral: { color: "rgba(236,234,252,0.6)", bg: "rgba(255,255,255,0.05)" },
  outline: { color: "#f87171", bg: "rgba(248,113,113,0.08)" },
};

export function Badge({ variant, label }: { variant: TagVariant; label: string }) {
  const { color, bg } = VARIANT_COLORS[variant];
  return (
    <span
      className="inline-flex items-center rounded-lg px-[11px] py-[4px] text-[11px] tracking-wide"
      style={{ color, background: bg, border: `1px solid ${color}33`, boxShadow: `0 0 12px ${color}22` }}
    >
      {label}
    </span>
  );
}
