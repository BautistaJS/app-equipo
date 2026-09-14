export default function KpiTile({
  label,
  value,
  delta,
}: {
  label: string;
  value: string | number;
  delta?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 px-[18px] shadow-[var(--shadow)]">
      <div className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="num mt-2 font-display text-[26px] font-semibold">{value}</div>
      {delta && <div className="mt-1 text-[12px] text-ink-soft">{delta}</div>}
    </div>
  );
}
