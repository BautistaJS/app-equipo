import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "NEXT LEVEL",
    short_name: "NEXT LEVEL",
    description: "Finanzas, clientes y comisión de equipo, todo en un lugar.",
    lang: "es-AR",
    categories: ["finance", "business", "productivity"],
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b1210",
    theme_color: "#0c8558",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Clientes", url: "/dashboard/clientes", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Finanzas", url: "/dashboard/finanzas", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Equipo", url: "/dashboard/equipo", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
