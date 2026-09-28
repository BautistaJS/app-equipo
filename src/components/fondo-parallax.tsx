"use client";

import { useEffect, useRef } from "react";

/**
 * Capa de fondo (puntitos + luces de marca) fija detrás de todo el contenido, que se
 * desplaza a una fracción de la velocidad del scroll — como las páginas de Arc — en vez
 * de quedar 100% inmóvil (el "background-attachment: fixed" que reemplaza además falla
 * en Safari de iOS). Dos capas a velocidades distintas para que se note la profundidad.
 */
export default function FondoParallax() {
  const lejosRef = useRef<HTMLDivElement>(null);
  const cercaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    function update() {
      const y = window.scrollY;
      if (lejosRef.current) lejosRef.current.style.transform = `translate3d(0, ${y * 0.04}px, 0)`;
      if (cercaRef.current) cercaRef.current.style.transform = `translate3d(0, ${y * 0.1}px, 0)`;
      raf = 0;
    }
    function onScroll() {
      if (!raf) raf = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="fondo-parallax" aria-hidden="true">
      <div ref={lejosRef} className="fondo-parallax-capa fondo-parallax-luces" />
      <div ref={cercaRef} className="fondo-parallax-capa fondo-parallax-puntos" />
    </div>
  );
}
