"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/** Color de acento por sección — duplica a mano los valores de .theme-* en globals.css
 * porque acá hace falta el hex plano (el barrido no puede depender de que la página
 * destino ya haya montado su propio .theme-* para heredar la var CSS). Si se agrega
 * una sección nueva con color propio, sumarla acá también. */
const ACENTO_POR_RUTA: Record<string, string> = {
  "/dashboard": "#0c8558",
  "/dashboard/clientes": "#3b6fc4",
  "/dashboard/finanzas": "#b6812e",
  "/dashboard/equipo": "#7c5cc4",
  "/dashboard/rendimiento": "#c2703a",
  "/dashboard/calendario": "#c14f74",
  "/dashboard/perfil": "#0c8558",
  "/dashboard/admin": "#0c8558",
};

function acentoDe(href: string): string {
  const base = "/" + href.split("/").filter(Boolean).slice(0, 2).join("/");
  return ACENTO_POR_RUTA[base] ?? ACENTO_POR_RUTA["/dashboard"];
}

const DURACION_MS = 190;

/** Barrido de color al cambiar de sección (estilo stripe.com/Framer): un velo del
 * acento de la sección destino cruza la pantalla en vez de un corte seco entre una
 * página y otra. Se dispara al detectar el click (no espera a que Next termine de
 * navegar) y se retira recién cuando el pathname ya cambió, así tapa cualquier demora
 * de la navegación en vez de solo decorar una transición instantánea. */
export default function PageSweep() {
  const pathname = usePathname();
  const [fase, setFase] = useState<"idle" | "entrando" | "saliendo">("idle");
  const [color, setColor] = useState(ACENTO_POR_RUTA["/dashboard"]);
  const inicioRef = useRef(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest("a");
      const href = a?.getAttribute("href");
      if (!href || !href.startsWith("/dashboard") || href === window.location.pathname) return;
      setColor(acentoDe(href));
      inicioRef.current = Date.now();
      setFase("entrando");
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (fase === "idle") return;
    const falta = Math.max(0, DURACION_MS - (Date.now() - inicioRef.current));
    const t = window.setTimeout(() => setFase("saliendo"), falta);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (fase !== "saliendo") return;
    const t = window.setTimeout(() => setFase("idle"), DURACION_MS);
    return () => window.clearTimeout(t);
  }, [fase]);

  if (fase === "idle") return null;
  return (
    <div
      className={`page-sweep ${fase === "entrando" ? "page-sweep-in" : "page-sweep-out"}`}
      style={{ background: color }}
      aria-hidden="true"
    />
  );
}
