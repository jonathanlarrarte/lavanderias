import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { NebulaBackground } from "@/components/NebulaBackground";
import "./globals.css";
import "./design-system.css";
import { Providers } from "./providers";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  title: "SpinPay · Consola",
  description: "Consola de administración de SpinPay — lavanderías con pago por QR",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body className="min-h-screen bg-page font-sans text-[15px] leading-[1.55] text-ink antialiased">
        <NebulaBackground />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
