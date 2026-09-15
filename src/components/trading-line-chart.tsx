"use client";

import { useRef, useState } from "react";
import { fmtMoney } from "@/lib/utils";

type Point = { label: string; ingreso: number; gasto: number };

/** Gráfico de líneas estilo trading: Ingreso vs. Gasto por mes, un solo eje (ARS). */
export default function TradingLineChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const max = Math.max(1, ...data.map((d) => Math.max(d.ingreso, d.gasto)));
  const w = Math.max(480, data.length * 68);
  const h = 240;
  const padTop = 16;
  const padBottom = 30;
  const padX = 8;
  const plotH = h - padTop - padBottom;
  const plotW = w - padX * 2;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;

  const x = (i: number) => padX + i * stepX;
  const y = (v: number) => padTop + plotH - (v / max) * plotH;

  function pathFor(key: "ingreso" | "gasto") {
    return data.map((d, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(d[key])}`).join(" ");
  }

  function areaFor(key: "ingreso" | "gasto") {
    const line = data.map((d, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(d[key])}`).join(" ");
    return `${line} L ${x(data.length - 1)} ${padTop + plotH} L ${x(0)} ${padTop + plotH} Z`;
  }

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const px = e.clientX - rect.left;
    const i = stepX > 0 ? Math.round((px - padX) / stepX) : 0;
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  }

  const gridSteps = 4;
  const active = hover != null ? data[hover] : null;

  return (
    <div className="overflow-x-auto">
      <div className="relative inline-block">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          width={w}
          height={h}
          role="img"
          aria-label="Ingreso vs. gasto por mes, gráfico de líneas"
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="fillIngreso" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="fillGasto" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--danger)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--danger)" stopOpacity="0" />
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

          <path d={areaFor("gasto")} fill="url(#fillGasto)" />
          <path d={areaFor("ingreso")} fill="url(#fillIngreso)" />

          <path d={pathFor("gasto")} fill="none" stroke="var(--danger)" strokeWidth={2} />
          <path d={pathFor("ingreso")} fill="none" stroke="var(--accent)" strokeWidth={2} />

          {data.map((d, i) => (
            <g key={i}>
              <circle cx={x(i)} cy={y(d.gasto)} r={hover === i ? 4.5 : 2.5} fill="var(--surface)" stroke="var(--danger)" strokeWidth={2} />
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
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-ink-soft">
                <span className="inline-block h-[2px] w-3" style={{ background: "var(--danger)" }} />
                Gasto
              </span>
              <span className="num font-semibold">${fmtMoney(active.gasto)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center gap-4 text-[11.5px] text-ink-soft">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5" style={{ background: "var(--accent)" }} />
          Ingreso
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5" style={{ background: "var(--danger)" }} />
          Gasto
        </span>
      </div>
    </div>
  );
}
