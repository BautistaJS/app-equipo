const ILLUSTRATIONS = {
  sprout: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <path d="M32 54V30" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M32 30c0-9-7-14-16-14 0 9 7 14 16 14Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <path
        d="M32 24c0-7 6-11 14-11 0 7-6 11-14 11Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <ellipse cx="32" cy="56" rx="14" ry="3" fill="var(--surface-2)" />
    </svg>
  ),
  inbox: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <rect x="10" y="24" width="44" height="28" rx="4" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <path d="M10 34h13l3 6h12l3-6h13" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M20 24l4-12h16l4 12" stroke="var(--line)" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  chart: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <rect x="10" y="12" width="44" height="40" rx="5" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <rect x="18" y="34" width="6" height="12" rx="1.5" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
      <rect x="29" y="28" width="6" height="18" rx="1.5" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
      <rect x="40" y="20" width="6" height="26" rx="1.5" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
    </svg>
  ),
  people: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <circle cx="32" cy="24" r="8" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
      <path d="M18 52c0-8 6-13 14-13s14 5 14 13" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="13" cy="30" r="5" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <circle cx="51" cy="30" r="5" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <path d="M5 50c0-6 3-9 8-9M59 50c0-6-3-9-8-9" stroke="var(--line)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  calendar: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <rect x="10" y="14" width="44" height="40" rx="5" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <path d="M10 27h44" stroke="var(--line)" strokeWidth="2" />
      <path d="M22 9v10M42 9v10" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="20" y="34" width="8" height="7" rx="2" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
      <circle cx="38" cy="37.5" r="2" fill="var(--line)" />
      <circle cx="46" cy="37.5" r="2" fill="var(--line)" />
      <circle cx="24" cy="47" r="2" fill="var(--line)" />
      <circle cx="32" cy="47" r="2" fill="var(--line)" />
    </svg>
  ),
  wallet: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <path d="M14 20l30-9v9" stroke="var(--line)" strokeWidth="2" strokeLinejoin="round" />
      <rect x="9" y="20" width="46" height="32" rx="6" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <rect x="37" y="30" width="18" height="12" rx="4" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="2" />
      <circle cx="45" cy="36" r="2" fill="var(--accent)" />
    </svg>
  ),
  trophy: (
    <svg viewBox="0 0 64 64" fill="none" className="h-12 w-12">
      <path
        d="M22 14h20v14c0 6-4.5 11-10 11s-10-5-10-11V14Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <path d="M22 17h-6c-1 0-2 1-2 2.5 0 4.5 3.5 8 7.5 8.5" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      <path d="M42 17h6c1 0 2 1 2 2.5 0 4.5-3.5 8-7.5 8.5" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 39v7" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="24" y="46" width="16" height="4" rx="1.5" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="2" />
      <ellipse cx="32" cy="55" rx="14" ry="3" fill="var(--surface-2)" />
    </svg>
  ),
} as const;

/** Lleva la vista a un formulario (por id) y deja el cursor en su primer campo. */
export function enfocarForm(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea")?.focus({ preventScroll: true });
}

export default function EmptyState({
  variant = "inbox",
  title,
  subtitle,
  accion,
  children,
}: {
  variant?: keyof typeof ILLUSTRATIONS;
  title: string;
  subtitle?: string;
  /** Botón con el siguiente paso (ej. "Cargar mi primer gasto"). */
  accion?: { label: string; onClick: () => void };
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <span className="empty-state-respira">{ILLUSTRATIONS[variant]}</span>
      <p className="font-semibold text-ink">{title}</p>
      {subtitle && <p className="max-w-[280px] text-[13px] text-ink-faint">{subtitle}</p>}
      {accion && (
        <button type="button" onClick={accion.onClick} className="btn-primary mt-2">
          {accion.label}
        </button>
      )}
      {children}
    </div>
  );
}
