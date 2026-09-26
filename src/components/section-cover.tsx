"use client";

import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { useMiNivel } from "@/components/niveles-context";
import { altoCordillera } from "@/lib/niveles";

/**
 * Portada de sección: franja con el color de la sección (var(--accent)) y un ícono
 * grande. Al bajar en la pantalla se reemplaza por una barra fina con el título,
 * para no ocupar espacio en listas largas.
 */
export default function SectionCover({
  Icon,
  title,
  miniTitle,
  subtitle,
  actions,
  footer,
  motivo = "montaña",
}: {
  Icon: LucideIcon;
  title: React.ReactNode;
  miniTitle?: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  /** "montaña" (cordillera, default) o "topo" (líneas de nivel — para portadas
   * bajas y anchas donde la silueta de picos no se lee bien). */
  motivo?: "montaña" | "topo";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const watermarkRef = useRef<SVGSVGElement>(null);
  const [compacta, setCompacta] = useState(false);
  const miNivel = useMiNivel();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => setCompacta(!e.isIntersecting && e.boundingClientRect.top < 0),
      { rootMargin: "-64px 0px 0px 0px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Profundidad sutil: el ícono de fondo se mueve más lento que el resto al scrollear.
  useEffect(() => {
    const el = ref.current;
    const wm = watermarkRef.current;
    if (!el || !wm) return;
    function update() {
      if (!el || !wm) return;
      const top = el.getBoundingClientRect().top;
      wm.style.transform = `translateY(${top * -0.06}px)`;
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const textoMini = miniTitle ?? (typeof title === "string" ? title : "");

  return (
    <>
      <div className="section-mini-wrap" aria-hidden={!compacta}>
        <div className={`section-mini ${compacta ? "is-on" : ""}`}>
          <Icon size={16} strokeWidth={2.2} />
          <span className="truncate">{textoMini}</span>
        </div>
      </div>
      <div className="section-cover-wrap mb-6">
        <div className="section-cover-glow" aria-hidden="true" />
        <div
          ref={ref}
          className={`section-cover borde-trazo ${motivo === "topo" ? "firma-topo" : "firma"}`}
          style={{ ["--firma-alto" as string]: altoCordillera(miNivel) }}
        >
        <Icon ref={watermarkRef} aria-hidden="true" className="section-cover-watermark" strokeWidth={1.5} />
        <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="section-cover-badge">
              <Icon size={26} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[26px] font-semibold leading-tight">{title}</h2>
              {subtitle && <div className="mt-0.5 text-[13px] opacity-85">{subtitle}</div>}
            </div>
          </div>
          {actions && <div className="section-cover-actions flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {footer && <div className="relative mt-3.5">{footer}</div>}
        </div>
      </div>
    </>
  );
}
