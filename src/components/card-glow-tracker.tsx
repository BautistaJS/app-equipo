"use client";

import { useEffect } from "react";

/** Luz ambiental que sigue el cursor sobre las tarjetas ".glow-card" (estilo Linear /
 * Vercel dashboard) — un solo listener a nivel documento en vez de uno por tarjeta,
 * así las páginas solo necesitan sumar la clase sin importar nada nuevo. Desktop
 * únicamente (touch no tiene "hover" continuo, el toque ya activa :active). */
export default function CardGlowTracker() {
  useEffect(() => {
    if (window.matchMedia?.("(pointer: coarse)").matches) return;
    function onMove(e: PointerEvent) {
      const el = (e.target as HTMLElement)?.closest?.(".glow-card") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
    }
    document.addEventListener("pointermove", onMove, { passive: true });
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  return null;
}
