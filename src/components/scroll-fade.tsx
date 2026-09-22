"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Envuelve un contenedor con scroll horizontal y agrega un degradé en los
 * bordes cuando hay más contenido para ese lado — mismo affordance que las
 * filas de Netflix/Apple TV+, para que quede claro que se puede seguir
 * deslizando en tablas y tiras anchas.
 */
export default function ScrollFade({
  children,
  className,
  innerClassName,
}: {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    function update() {
      if (!el) return;
      setLeft(el.scrollLeft > 4);
      setRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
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
    <div className={`scroll-fade-wrap ${className ?? ""}`}>
      <div ref={ref} className={`overflow-x-auto ${innerClassName ?? ""}`}>
        {children}
      </div>
      <div className={`scroll-fade-edge scroll-fade-left ${left ? "is-on" : ""}`} aria-hidden="true" />
      <div className={`scroll-fade-edge scroll-fade-right ${right ? "is-on" : ""}`} aria-hidden="true" />
    </div>
  );
}
