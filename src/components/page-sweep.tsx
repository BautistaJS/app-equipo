"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { playWhoosh } from "@/lib/sound";

const DURACION_MOTIVO_MS = 620;
const DURACION_SALIDA_MS = 240;

/** Transición al cambiar de sección: en vez de un corte seco o un velo de color
 * plano, un flash suave con un brillo diagonal (como el intro de una transmisión
 * en vivo) y el isotipo de la marca apareciendo con glow en el centro — mismo
 * mecanismo de máscara que brand-splash.tsx. Se dispara al detectar el click (no
 * espera a que Next termine de navegar). La marca siempre completa su animación
 * entera (aparece, brilla, se apaga) antes de empezar a revelar la página nueva —
 * si la navegación tarda más que eso, la pantalla se queda cubierta esperando en
 * vez de cortar la animación a la mitad. */
export default function PageSweep() {
  const pathname = usePathname();
  const [fase, setFase] = useState<"idle" | "entrando" | "saliendo">("idle");
  const inicioRef = useRef(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest("a");
      const href = a?.getAttribute("href");
      if (!href || !href.startsWith("/dashboard") || href === window.location.pathname) return;
      inicioRef.current = Date.now();
      setFase("entrando");
      playWhoosh();
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (fase === "idle") return;
    const falta = Math.max(0, DURACION_MOTIVO_MS - (Date.now() - inicioRef.current));
    const t = window.setTimeout(() => setFase("saliendo"), falta);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (fase !== "saliendo") return;
    const t = window.setTimeout(() => setFase("idle"), DURACION_SALIDA_MS);
    return () => window.clearTimeout(t);
  }, [fase]);

  if (fase === "idle") return null;
  return (
    <div className={`page-sweep ${fase === "entrando" ? "page-sweep-in" : "page-sweep-out"}`} aria-hidden="true">
      <span className="page-sweep-glow" style={{ animationDuration: `${DURACION_MOTIVO_MS}ms` }} />
      <span className="page-sweep-mark" style={{ animationDuration: `${DURACION_MOTIVO_MS}ms` }} />
    </div>
  );
}
