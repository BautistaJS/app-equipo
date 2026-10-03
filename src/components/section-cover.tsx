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
  const miniRef = useRef<HTMLDivElement>(null);
  const [compacta, setCompacta] = useState(false);
  const miNivel = useMiNivel();

  // Traspaso entre el título grande y la barra mini: en vez de un corte seco cuando
  // el header sale de pantalla, los dos se desenfocan/cruzan en simultáneo con el scroll
  // (como el header de apple.com) — el ícono de fondo sigue moviéndose más lento (parallax).
  useEffect(() => {
    const el = ref.current;
    const wm = watermarkRef.current;
    const mini = miniRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    function update() {
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (wm) wm.style.transform = `translateY(${top * -0.06}px)`;
      if (reduce) {
        setCompacta(top < -64);
        return;
      }
      const progress = Math.min(1, Math.max(0, -top / 90));
      el.style.opacity = String(1 - progress);
      el.style.filter = progress > 0.02 ? `blur(${(progress * 5).toFixed(1)}px)` : "";
      if (mini) {
        mini.style.opacity = String(progress);
        mini.style.transform = progress > 0.02 ? "none" : "translateY(-110%)";
        mini.style.filter = progress < 0.98 ? `blur(${((1 - progress) * 5).toFixed(1)}px)` : "";
        mini.style.pointerEvents = progress > 0.5 ? "auto" : "none";
      }
      setCompacta(progress > 0.5);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const textoMini = miniTitle ?? (typeof title === "string" ? title : "");

  return (
    <>
      <div className="section-mini-wrap" aria-hidden={!compacta}>
        <div ref={miniRef} className={`section-mini ${compacta ? "is-on" : ""}`}>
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
        <div className="grano-cine" aria-hidden="true" />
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
