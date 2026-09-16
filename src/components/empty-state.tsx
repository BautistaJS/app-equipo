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
} as const;

export default function EmptyState({
  variant = "inbox",
  title,
  subtitle,
  children,
}: {
  variant?: keyof typeof ILLUSTRATIONS;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      {ILLUSTRATIONS[variant]}
      <p className="font-semibold text-ink">{title}</p>
      {subtitle && <p className="max-w-[280px] text-[12.5px] text-ink-faint">{subtitle}</p>}
      {children}
    </div>
  );
}
