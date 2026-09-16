"use client";

import { useRef, useState } from "react";
import { fmtMoney } from "@/lib/utils";

type Point = { label: string; ingreso: number };

/** Gráfico de líneas estilo trading: progreso de ingreso mes a mes (ARS). */
export default function TradingLineChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const max = Math.max(1, ...data.map((d) => d.ingreso));
  const w = Math.max(480, data.length * 68);
  const h = 220;
  const padTop = 16;
  const padBottom = 30;
  const padX = 8;
  const plotH = h - padTop - padBottom;
  const plotW = w - padX * 2;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;

  const x = (i: number) => padX + i * stepX;
  const y = (v: number) => padTop + plotH - (v / max) * plotH;

  const linePath = data.map((d, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(d.ingreso)}`).join(" ");
  const areaPath = `${linePath} L ${x(data.length - 1)} ${padTop + plotH} L ${x(0)} ${padTop + plotH} Z`;

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const px = e.clientX - rect.left;
    const i = stepX > 0 ? Math.round((px - padX) / stepX) : 0;
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  }

  const gridSteps = 4;
  const active = hover != null ? data[hover] : null;
  const prev = hover != null && hover > 0 ? data[hover - 1] : null;
  const variacion = active && prev && prev.ingreso !== 0 ? ((active.ingreso - prev.ingreso) / Math.abs(prev.ingreso)) * 100 : null;

  return (
    <div className="overflow-x-auto">
      <div className="relative inline-block">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          width={w}
          height={h}
          role="img"
          aria-label="Progreso del ingreso por mes, gráfico de líneas"
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="fillIngreso" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {Array.from({ length: gridSteps + 1 }).map((_, i) => {
            const gy = padTop + (plotH / gridSteps) * i;
            return (
              <line
                key={i}
                x1={0}
                x2={w}
                y1={gy}
                y2={gy}
                stroke="var(--line)"
                strokeWidth={1}
                opacity={i === gridSteps ? 1 : 0.5}
              />
            );
          })}

          <path d={areaPath} fill="url(#fillIngreso)" />
          <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth={2} />

          {data.map((d, i) => (
            <g key={i}>
              <circle
                cx={x(i)}
                cy={y(d.ingreso)}
                r={hover === i ? 4.5 : 2.5}
                fill="var(--surface)"
                stroke="var(--accent)"
                strokeWidth={2}
              />
              <text x={x(i)} y={h - 8} textAnchor="middle" fontSize={11} fill="var(--ink-faint)">
                {d.label}
              </text>
            </g>
          ))}

          {hover != null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--ink-faint)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}
        </svg>

        {active && hover != null && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-[130px] rounded-lg border border-line bg-surface px-2.5 py-2 text-[11.5px] shadow-[var(--shadow-lift)]"
            style={{
              left: Math.min(Math.max(x(hover) - 65, 4), w - 138),
            }}
          >
            <div className="mb-1 font-semibold">{active.label}</div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-ink-soft">
                <span className="inline-block h-[2px] w-3" style={{ background: "var(--accent)" }} />
                Ingreso
              </span>
              <span className="num font-semibold">${fmtMoney(active.ingreso)}</span>
            </div>
            {variacion != null && (
              <div
                className="mt-1 border-t border-line pt-1 text-[10.5px] font-semibold"
                style={{ color: variacion >= 0 ? "var(--success)" : "var(--danger)" }}
              >
                {variacion >= 0 ? "↑" : "↓"} {Math.round(Math.abs(variacion))}% vs {prev!.label}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
