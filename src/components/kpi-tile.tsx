"use client";

import { useEffect, useRef, useState } from "react";

export type Trend = { pct: number; goodDirection?: "up" | "down" };

/** Anima el valor mostrado de un número a otro (o desde 0 al montar), preservando
 * cualquier prefijo/sufijo no numérico (ej. "US$", "%"). Si el valor no matchea un
 * patrón numérico, se muestra tal cual, sin animar. */
function useCountUp(display: string | number) {
  const [shown, setShown] = useState(() => String(display));
  const prevRef = useRef<number | null>(null);

  useEffect(() => {
    const str = String(display);
    const m = str.match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
    if (!m) {
      setShown(str);
      return;
    }
    const [, prefix, numStr, suffix] = m;
    const target = Number(numStr.replace(/\./g, "").replace(",", "."));
    if (Number.isNaN(target)) {
      setShown(str);
      return;
    }
    const start = prevRef.current ?? 0;
    prevRef.current = target;
    if (start === target) {
      setShown(str);
      return;
    }
    const duration = 700;
    const startTime = performance.now();
    let raf: number;
    function tick(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(start + (target - start) * eased);
      setShown(`${prefix}${current.toLocaleString("es-AR")}${suffix}`);
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
     
  }, [display]);

  return shown;
}

export default function KpiTile({
  label,
  value,
  delta,
  trend,
  sparkline,
}: {
  label: string;
  value: string | number;
  delta?: string;
  trend?: Trend;
  /** Serie corta (ej. últimos 7 días) para una mini-tendencia al lado del número. */
  sparkline?: number[];
}) {
  const shown = useCountUp(value);
  return (
    <div className="rounded-xl border border-line bg-surface p-4 px-[18px] shadow-[var(--shadow)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
        {trend && <TrendChip trend={trend} />}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div
          className="num font-display text-[30px] font-bold leading-tight tracking-tight"
          style={{
            background: "linear-gradient(135deg, var(--ink) 35%, var(--accent))",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {shown}
        </div>
        {sparkline && sparkline.length > 1 && <Sparkline data={sparkline} />}
      </div>
      {delta && <div className="mt-1 text-[12px] text-ink-soft">{delta}</div>}
    </div>
  );
}

function Sparkline({ data }: { data: number[] }) {
  const w = 56;
  const h = 22;
  const max = Math.max(1, ...data);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const step = w / (data.length - 1);
  const points = data.map((v, i) => `${i * step},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="mb-0.5 flex-none" aria-hidden="true">
      <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
