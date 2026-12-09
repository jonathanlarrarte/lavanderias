import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // El service worker tiene que poder controlar todo el sitio.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/" }, { key: "Cache-Control", value: "no-cache" }] }];
  },
};

export default nextConfig;
