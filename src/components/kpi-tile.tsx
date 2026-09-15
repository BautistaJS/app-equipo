export type Trend = { pct: number; goodDirection?: "up" | "down" };

export default function KpiTile({
  label,
  value,
  delta,
  trend,
}: {
  label: string;
  value: string | number;
  delta?: string;
  trend?: Trend;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 px-[18px] shadow-[var(--shadow)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
        {trend && <TrendChip trend={trend} />}
      </div>
      <div className="num mt-2 font-display text-[26px] font-semibold">{value}</div>
      {delta && <div className="mt-1 text-[12px] text-ink-soft">{delta}</div>}
    </div>
  );
}

function TrendChip({ trend }: { trend: Trend }) {
  const { pct, goodDirection = "up" } = trend;
  if (!Number.isFinite(pct)) return null;
  const flat = Math.round(pct) === 0;
  const up = pct > 0;
  const good = flat ? true : goodDirection === "up" ? up : !up;
  return (
    <span
      className="flex-none rounded-full px-1.5 py-0.5 text-[10.5px] font-bold"
      style={{
        background: flat ? "var(--surface-2)" : good ? "var(--success-soft)" : "var(--danger-soft)",
        color: flat ? "var(--ink-faint)" : good ? "var(--success)" : "var(--danger)",
      }}
      title="Comparado con el mes anterior"
    >
      {flat ? "→ 0%" : up ? `↑ ${Math.round(pct)}%` : `↓ ${Math.round(Math.abs(pct))}%`}
    </span>
  );
}
