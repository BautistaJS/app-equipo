"use client";

import { useMemo, useState } from "react";
import { fmtDate } from "@/lib/utils";
import ScrollFade from "@/components/scroll-fade";

const DIA_MS = 24 * 60 * 60 * 1000;

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Mapa de calor semanal (estilo GitHub) de altas por día, últimas ~14 semanas
 * (o terminando en `endDate`, para poder anclarlo a un año pasado). */
export default function ActivityHeatmap({
  dates,
  weeks = 14,
  endDate,
  unidad = "cliente",
  rangeLabel,
}: {
  dates: (string | null)[];
  weeks?: number;
  /** Última fecha del rango (ISO, YYYY-MM-DD) — por defecto hoy. */
  endDate?: string;
  /** Sustantivo para el hover, ej. "cliente", "movimiento". */
  unidad?: string;
  /** Texto de la izquierda cuando no hay hover — por defecto "Últimas N semanas". */
  rangeLabel?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of dates) {
      if (!d) continue;
      map.set(d, (map.get(d) || 0) + 1);
    }
    return map;
  }, [dates]);

  const days = weeks * 7;
  const today = endDate ? new Date(endDate + "T00:00:00") : new Date();
  today.setHours(0, 0, 0, 0);
  // Alinear al domingo de la semana actual para armar columnas prolijas.
  const end = new Date(today);
  end.setDate(end.getDate() + (6 - end.getDay()));
  const start = new Date(end.getTime() - (days - 1) * DIA_MS);

  const cells: { date: string; count: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * DIA_MS);
    const key = isoDate(d);
    cells.push({ date: key, count: counts.get(key) || 0 });
  }

  const max = Math.max(1, ...cells.map((c) => c.count));

  function colorFor(count: number) {
    if (count === 0) return "var(--surface-2)";
    const t = count / max;
    if (t > 0.75) return "var(--accent)";
    if (t > 0.45) return "color-mix(in srgb, var(--accent) 65%, var(--surface-2))";
    return "color-mix(in srgb, var(--accent) 35%, var(--surface-2))";
  }

  const cols: { date: string; count: number }[][] = [];
  for (let i = 0; i < cells.length; i += 7) cols.push(cells.slice(i, i + 7));

  const hoverCell = hover ? cells.find((c) => c.date === hover) : null;
  const hoyIso = isoDate(new Date());

  return (
    <div className="relative">
      <ScrollFade innerClassName="flex gap-[3px] pb-1">
        {cols.map((col, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {col.map((c) => (
              <div
                key={c.date}
                onMouseEnter={() => setHover(c.date)}
                onMouseLeave={() => setHover((h) => (h === c.date ? null : h))}
                className={`h-[11px] w-[11px] flex-none rounded-[2.5px] ${c.date === hoyIso ? "heatmap-celda-hoy" : ""}`}
                style={{ background: colorFor(c.count) }}
              />
            ))}
          </div>
        ))}
      </ScrollFade>
      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-faint">
        <span>
          {hoverCell
            ? `${hoverCell.count} ${unidad}${hoverCell.count === 1 ? "" : "s"} · ${fmtDate(hoverCell.date)}`
            : rangeLabel ?? `Últimas ${weeks} semanas`}
        </span>
        <span className="flex items-center gap-1">
          Menos
          {["var(--surface-2)", "color-mix(in srgb, var(--accent) 35%, var(--surface-2))", "color-mix(in srgb, var(--accent) 65%, var(--surface-2))", "var(--accent)"].map(
            (bg, i) => (
              <span key={i} className="h-[10px] w-[10px] rounded-[2px]" style={{ background: bg }} />
            ),
          )}
          Más
        </span>
      </div>
    </div>
  );
}
