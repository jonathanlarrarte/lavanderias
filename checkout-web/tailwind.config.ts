import type { Config } from "tailwindcss";

export default {
  // Misma paleta que panel-admin (mismo mundo visual oscuro, ver su
  // tailwind.config.ts) — así el cliente final ve la misma marca que ya vio
  // en la pantalla física del dispositivo.
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        page: "#0a0b14",
        surface: "rgba(255,255,255,0.045)",
        "surface-hover": "rgba(255,255,255,0.07)",
        divider: "rgba(255,255,255,0.1)",
        "divider-soft": "rgba(255,255,255,0.06)",
        ink: {
          DEFAULT: "#eceafc",
          dim: "rgba(236,234,252,0.7)",
          dimmer: "rgba(236,234,252,0.55)",
          faint: "rgba(236,234,252,0.4)",
        },
        accent: {
          DEFAULT: "#a78bfa",
          tint: "rgba(167,139,250,0.12)",
          strong: "rgba(167,139,250,0.22)",
          glow: "rgba(167,139,250,0.55)",
        },
        cyan: {
          DEFAULT: "#38bdf8",
          glow: "rgba(56,189,248,0.5)",
        },
        pink: {
          DEFAULT: "#ec4899",
          glow: "rgba(236,72,153,0.5)",
        },
        warn: {
          DEFAULT: "#fbbf24",
          tint: "rgba(251,191,36,0.1)",
        },
        danger: {
          DEFAULT: "#f87171",
          tint: "rgba(248,113,113,0.1)",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-space-grotesk)", "var(--font-inter)", "system-ui", "sans-serif"],
      },
      backdropBlur: {
        xs: "6px",
      },
    },
  },
  plugins: [],
} satisfies Config;
