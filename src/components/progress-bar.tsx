"use client";

import { useEffect, useState } from "react";

/** Barra de progreso que arranca en 0 y se llena hasta `pct` al montar, en vez de aparecer ya completa. */
export default function ProgressBar({ pct, className = "" }: { pct: number; className?: string }) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setWidth(Math.max(3, pct)));
    return () => cancelAnimationFrame(raf);
  }, [pct]);

  return (
    <div className={`h-2.5 rounded-full bg-surface-2 ${className}`}>
      <div
        className="h-2.5 rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${width}%`, background: "linear-gradient(90deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 70%, #fff) 100%)" }}
      />
    </div>
  );
}
