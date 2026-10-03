"use client";

import { Children, useEffect, useRef, useState } from "react";

/**
 * Envuelve una tira de KpiTile: en escritorio queda como grilla normal, y en
 * mobile se vuelve una tira deslizable con snap y puntitos indicadores debajo
 * (como el "page control" nativo de iOS) en vez de amontonarse en columnas.
 */
export default function KpiCarousel({ children, className }: { children: React.ReactNode; className?: string }) {
  const items = Children.toArray(children);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    function update() {
      const first = el?.children[0] as HTMLElement | undefined;
      if (!el || !first) return;
      const itemW = first.getBoundingClientRect().width + 12;
      setActive(Math.round(el.scrollLeft / itemW));
    }
    update();
    el.addEventListener("scroll", update, { passive: true });
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      obs.disconnect();
    };
  }, []);

  return (
    <div className={className}>
      <div ref={scrollerRef} className="kpi-carousel" style={{ ["--kpi-cols" as string]: items.length <= 5 ? items.length : Math.ceil(items.length / 2) }}>
        {items.map((child, i) => (
          <div key={i} className="kpi-carousel-item">
            {child}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <div className="kpi-carousel-dots" aria-hidden="true">
          {items.map((_, i) => (
            <span key={i} className={`kpi-carousel-dot ${i === active ? "is-on" : ""}`} />
          ))}
        </div>
      )}
    </div>
  );
}
