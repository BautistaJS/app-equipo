"use client";

import { useEffect, useRef, useState } from "react";
import { fmtCompact } from "@/lib/utils";
import Tooltip from "@/components/tooltip";

export type Trend = { pct: number; goodDirection?: "up" | "down" };

const COMPACT_FROM = 1_000_000;

/** Anima el valor mostrado de un número a otro (o desde 0 al montar), preservando
 * cualquier prefijo/sufijo no numérico (ej. "US$", "%"). Números grandes (1M+) se
 * animan directo en formato abreviado (1.2M), no dígito por dígito. Si el valor no
 * matchea un patrón numérico, se muestra tal cual, sin animar. */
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
    const compact = Math.abs(target) >= COMPACT_FROM;
    const format = (v: number) => (compact ? fmtCompact(v) : v.toLocaleString("es-AR"));
    const start = prevRef.current ?? 0;
    prevRef.current = target;
    if (start === target) {
      setShown(`${prefix}${format(target)}${suffix}`);
      return;
    }
    const duration = 700;
    const startTime = performance.now();
    let raf: number;
    function tick(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(start + (target - start) * eased);
      setShown(`${prefix}${format(current)}${suffix}`);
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
}: {
  label: string;
  value: string | number;
  delta?: string;
  trend?: Trend;
}) {
  const shown = useCountUp(value);
  const isCompact = shown !== String(value) && /[KM]$/.test(shown);
  const valueEl = (
    <div
      className="num mt-2 overflow-hidden text-ellipsis whitespace-nowrap font-display text-[22px] font-bold leading-tight tracking-tight sm:text-[30px]"
      style={{
        background: "linear-gradient(135deg, var(--ink) 35%, var(--accent))",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
      }}
    >
      {shown}
    </div>
  );
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4 px-[18px] shadow-[var(--shadow)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
        {trend && <TrendChip trend={trend} />}
      </div>
      {isCompact ? <Tooltip label={String(value)}>{valueEl}</Tooltip> : valueEl}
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
