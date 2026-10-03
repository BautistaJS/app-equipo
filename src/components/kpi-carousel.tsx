"use client";

import { Children } from "react";

/**
 * Envuelve una tira de KpiTile como grilla de tarjetas iguales: en escritorio reparte
 * en filas parejas (7 → 4+3 en vez de 6+1) y en celular son 2 columnas (si queda una
 * suelta, ocupa todo el ancho).
 */
export default function KpiCarousel({ children, className }: { children: React.ReactNode; className?: string }) {
  const items = Children.toArray(children);
  const cols = items.length <= 5 ? Math.max(items.length, 1) : Math.ceil(items.length / 2);
  return (
    <div className={className}>
      <div className="kpi-carousel" style={{ ["--kpi-cols" as string]: cols }}>
        {items.map((child, i) => (
          <div key={i} className="kpi-carousel-item">
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}
