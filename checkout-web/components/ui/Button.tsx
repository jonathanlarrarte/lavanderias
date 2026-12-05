"use client";

import { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "border border-accent/40 text-accent bg-accent-tint hover:bg-accent-strong disabled:opacity-40",
  secondary:
    "border border-white/10 text-ink bg-white/[0.03] hover:bg-white/[0.07] disabled:opacity-40",
};

export function Button({
  variant = "primary",
  className = "",
  style,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={`inline-flex cursor-pointer items-center justify-center rounded-[9px] px-3 py-[7px] font-display text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${className}`}
      style={variant === "primary" ? { boxShadow: "0 0 14px rgba(167,139,250,0.2)", ...style } : style}
      {...props}
    />
  );
}
