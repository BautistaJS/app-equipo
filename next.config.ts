import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El navegador que baja el corte de Revolution no se puede empaquetar junto al resto del código.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/api/revolution/sync": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
};

export default nextConfig;
