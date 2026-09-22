"use client";

import { useEffect, useRef } from "react";
import { monthLabelShort } from "@/lib/utils";

function mesesAlrededor(centro: string, antes: number, despues: number) {
  const [y, m] = centro.split("-").map(Number);
  const out: string[] = [];
  for (let i = -antes; i <= despues; i++) {
    const d = new Date(y, m - 1 + i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

/**
 * Selector de mes deslizable con scroll-snap: una tira de meses en vez de flechas
 * < >, con el mes elegido centrado y resaltado — como el selector de mes de Apple
 * Salud o el picker de fechas de Airbnb.
 */
export default function MonthStrip({
  value,
  onChange,
  before = 11,
  after = 1,
  className,
}: {
  value: string;
  onChange: (key: string) => void;
  before?: number;
  after?: number;
  className?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const meses = mesesAlrededor(value, before, after);

  useEffect(() => {
    const el = scrollerRef.current;
    const activo = el?.querySelector<HTMLElement>('[data-active="true"]');
    if (!el || !activo) return;
    el.scrollTo({ left: activo.offsetLeft - el.clientWidth / 2 + activo.clientWidth / 2, behavior: "auto" });
  }, []);

  return (
    <div ref={scrollerRef} className={`month-strip ${className ?? ""}`}>
      {meses.map((mk) => (
        <button
          key={mk}
          type="button"
          data-active={mk === value}
          onClick={() => onChange(mk)}
          className={`month-strip-chip ${mk === value ? "is-active" : ""}`}
        >
          {monthLabelShort(mk)}
        </button>
      ))}
    </div>
  );
}
