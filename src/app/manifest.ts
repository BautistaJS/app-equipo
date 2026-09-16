import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NEXT LEVEL",
    short_name: "NEXT LEVEL",
    description: "Finanzas, clientes y comisión de equipo, todo en un lugar.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f5f2ea",
    theme_color: "#1fae7e",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
  };
}
