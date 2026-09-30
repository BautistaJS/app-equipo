"use client";

import { useEffect } from "react";
import { useMiNivel } from "@/components/niveles-context";
import { nivelEmblemSvgString } from "@/components/nivel-emblem";

/** Favicon dinámico: mientras navegás la app, el ícono de la pestaña es el emblema
 * de TU nivel actual en vez del logo fijo — un detalle personal que cambia con vos.
 * Agrega un <link> nuevo (no toca el favicon estático de siempre) y lo saca al
 * desmontar, así el logo normal vuelve a aparecer en el login/fuera del dashboard. */
export default function FaviconNivel() {
  const nivel = useMiNivel();

  useEffect(() => {
    if (!nivel) return;
    const svg = nivelEmblemSvgString(nivel.nombre, 48);
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    document.head.appendChild(link);
    return () => {
      link.remove();
    };
  }, [nivel]);

  return null;
}
