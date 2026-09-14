type Point = { label: string; ingreso: number; gasto: number };

/** Barras agrupadas Ingreso vs Gasto por mes, en un solo eje (ARS). */
export default function MonthlyBarChart({ data }: { data: Point[] }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.ingreso, d.gasto)));
  const w = Math.max(420, data.length * 68);
  const h = 220;
  const padTop = 14;
  const padBottom = 28;
  const plotH = h - padTop - padBottom;
  const groupW = w / Math.max(1, data.length);
  const barW = Math.min(16, groupW * 0.28);
  const gap = 3;

  const gridSteps = 4;

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="Ingreso vs. gasto por mes">
        {Array.from({ length: gridSteps + 1 }).map((_, i) => {
          const y = padTop + (plotH / gridSteps) * i;
          return (
            <line
              key={i}
              x1={0}
              x2={w}
              y1={y}
              y2={y}
              stroke="var(--line)"
              strokeWidth={1}
              opacity={i === gridSteps ? 1 : 0.5}
            />
          );
        })}
        {data.map((d, i) => {
          const cx = groupW * i + groupW / 2;
          const hIngreso = (d.ingreso / max) * plotH;
          const hGasto = (d.gasto / max) * plotH;
          return (
            <g key={i}>
              <rect
                x={cx - barW - gap / 2}
                y={padTop + plotH - hIngreso}
                width={barW}
                height={Math.max(hIngreso, 1)}
                rx={3}
                fill="var(--accent)"
              >
                <title>{`${d.label} · Ingreso: $${Math.round(d.ingreso).toLocaleString("es-AR")}`}</title>
              </rect>
              <rect
                x={cx + gap / 2}
                y={padTop + plotH - hGasto}
                width={barW}
                height={Math.max(hGasto, 1)}
                rx={3}
                fill="var(--danger)"
              >
                <title>{`${d.label} · Gasto: $${Math.round(d.gasto).toLocaleString("es-AR")}`}</title>
              </rect>
              <text
                x={cx}
                y={h - 8}
                textAnchor="middle"
                fontSize={11}
                fill="var(--ink-faint)"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex items-center gap-4 text-[11.5px] text-ink-soft">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "var(--accent)" }} />
          Ingreso
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "var(--danger)" }} />
          Gasto
        </span>
      </div>
    </div>
  );
}
