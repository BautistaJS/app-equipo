"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { EVENTO_REFRESCAR } from "@/lib/use-refresh-event";
import { vibrar } from "@/lib/haptics";

const UMBRAL = 78;

/** Tirar hacia abajo desde el tope de la pantalla recarga los datos de la sección (solo táctil). */
export default function PullToRefresh() {
  const [dy, setDy] = useState(0);
  const [cargando, setCargando] = useState(false);
  const inicio = useRef<number | null>(null);
  const pasado = useRef(false);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    function onStart(e: TouchEvent) {
      const t = e.target as HTMLElement;
      if (window.scrollY > 0 || t.closest(".modal-backdrop, input, textarea, select, [data-no-pull]")) return;
      inicio.current = e.touches[0].clientY;
      pasado.current = false;
    }
    function onMove(e: TouchEvent) {
      if (inicio.current == null) return;
      const d = e.touches[0].clientY - inicio.current;
      if (d <= 0 || window.scrollY > 0) {
        setDy(0);
        return;
      }
      const amortiguado = Math.min(110, d * 0.5);
      setDy(amortiguado);
      if (amortiguado >= UMBRAL && !pasado.current) {
        pasado.current = true;
        vibrar("toque");
      }
    }
    function onEnd() {
      if (inicio.current == null) return;
      inicio.current = null;
      if (pasado.current) {
        setCargando(true);
        setDy(UMBRAL * 0.7);
        window.dispatchEvent(new Event(EVENTO_REFRESCAR));
        window.setTimeout(() => {
          setCargando(false);
          setDy(0);
        }, 900);
      } else {
        setDy(0);
      }
    }

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  if (dy <= 0 && !cargando) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-[57px] z-[35] flex justify-center md:hidden"
      style={{ transform: `translateY(${Math.min(dy, 90) - 40}px)` }}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-accent shadow-[var(--shadow-lift)]">
        <RefreshCw
          size={16}
          strokeWidth={2.4}
          className={cargando ? "animate-spin" : ""}
          style={cargando ? undefined : { transform: `rotate(${dy * 3}deg)`, opacity: Math.min(1, dy / UMBRAL) }}
        />
      </span>
    </div>
  );
}
