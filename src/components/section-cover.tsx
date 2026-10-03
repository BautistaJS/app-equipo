import type { LucideIcon } from "lucide-react";

/**
 * Encabezado de página: título en Saira con una esquina cortada, ícono en un chip,
 * acciones a la derecha y una línea de "tiempo" que se traza una vez al entrar.
 * Antes era un banner degradado enorme por sección; ahora ocupa una fila.
 * (`miniTitle` y `motivo` se aceptan por compatibilidad con las páginas que ya los pasan.)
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
  miniTitle?: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  motivo?: "montaña" | "topo";
}) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        <span className="page-head-icon" aria-hidden="true">
          <Icon size={20} strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h1 className="page-head-title">{title}</h1>
          {subtitle && <div className="page-head-sub">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
      {footer && <div className="page-head-footer">{footer}</div>}
    </header>
  );
}
