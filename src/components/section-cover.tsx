import type { LucideIcon } from "lucide-react";

/**
 * Portada de sección: franja con el color de la sección (var(--accent)) y un ícono
 * grande, para que cada pantalla se reconozca de un vistazo.
 */
export default function SectionCover({
  Icon,
  title,
  subtitle,
  actions,
  footer,
}: {
  Icon: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="section-cover mb-6">
      <Icon aria-hidden="true" className="section-cover-watermark" strokeWidth={1.5} />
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
  );
}
