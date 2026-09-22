"use client";

import { useId, useRef, useState } from "react";
import { fmtCompact, fmtMoney } from "@/lib/utils";
import ScrollFade from "@/components/scroll-fade";

type Point = { label: string; ingreso: number };
type XY = { x: number; y: number };

/** Curva suave que no se pasa de los puntos (interpolación monótona): no inventa picos ni valores negativos. */
function trazoSuave(pts: XY[]) {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M ${pts[0].x} ${pts[0].y}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    m[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  const t: number[] = new Array(n).fill(0);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      t[i] = tau * a * m[i];
      t[i + 1] = tau * b * m[i];
    }
  }
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const c1x = pts[i].x + dx[i] / 3;
    const c1y = pts[i].y + (t[i] * dx[i]) / 3;
    const c2x = pts[i + 1].x - dx[i] / 3;
    const c2y = pts[i + 1].y - (t[i + 1] * dx[i]) / 3;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  return d;
}

/** Gráfico de progreso de ingreso mes a mes (ARS): línea con degradé de marca, récord destacado y detalle al tocar. */
export default function TradingLineChart({ data }: { data: Point[] }) {
  const uid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const max = Math.max(1, ...data.map((d) => d.ingreso));
  const w = Math.max(480, data.length * 68);
  const h = 230;
  const padTop = 30;
  const padBottom = 30;
  const padX = 14;
  const plotH = h - padTop - padBottom;
  const plotW = w - padX * 2;
  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;

  const x = (i: number) => padX + i * stepX;
  const y = (v: number) => padTop + plotH - (v / max) * plotH;

  const pts = data.map((d, i) => ({ x: x(i), y: y(d.ingreso) }));
  const linePath = trazoSuave(pts);
  const areaPath = data.length > 1 ? `${linePath} L ${x(data.length - 1)} ${padTop + plotH} L ${x(0)} ${padTop + plotH} Z` : "";

  const iMax = data.length > 1 && data.some((d) => d.ingreso > 0) ? data.reduce((b, d, i) => (d.ingreso > data[b].ingreso ? i : b), 0) : -1;
  const iUltimo = data.length - 1;

  function seleccionar(e: React.PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || data.length === 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * w;
    const i = stepX > 0 ? Math.round((px - padX) / stepX) : 0;
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  }

  const gridSteps = 4;
  const active = hover != null ? data[hover] : null;
  const prev = hover != null && hover > 0 ? data[hover - 1] : null;
  const variacion = active && prev && prev.ingreso !== 0 ? ((active.ingreso - prev.ingreso) / Math.abs(prev.ingreso)) * 100 : null;

  return (
    <ScrollFade>
      <div className="relative inline-block">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          width={w}
          height={h}
          role="img"
          aria-label="Progreso del ingreso por mes, gráfico de líneas"
          onPointerDown={seleccionar}
          onPointerMove={(e) => e.pointerType === "mouse" && seleccionar(e)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
        >
          <defs>
            <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.38" />
              <stop offset="70%" stopColor="var(--brand-2)" stopOpacity="0.07" />
              <stop offset="100%" stopColor="var(--brand-2)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`linea-${uid}`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={w} y2={0}>
              <stop offset="0%" stopColor="var(--brand-2)" />
              <stop offset="100%" stopColor="var(--brand)" />
            </linearGradient>
            <filter id={`glow-${uid}`} x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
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
                strokeDasharray={i === gridSteps ? undefined : "2 5"}
                opacity={i === gridSteps ? 1 : 0.7}
              />
            );
          })}

          {areaPath && <path d={areaPath} fill={`url(#area-${uid})`} />}
          {data.length > 1 && (
            <>
              <path d={linePath} fill="none" stroke={`url(#linea-${uid})`} strokeWidth={6} opacity={0.35} filter={`url(#glow-${uid})`} />
              <path
                className="chart-line"
                pathLength={1}
                d={linePath}
                fill="none"
                stroke={`url(#linea-${uid})`}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}

          {data.map((d, i) => {
            const esPico = i === iMax;
            const activo = hover === i;
            return (
              <g key={i}>
                <circle
                  cx={x(i)}
                  cy={y(d.ingreso)}
                  r={activo ? 6 : esPico ? 5.5 : 3}
                  fill={esPico || activo ? "var(--brand)" : "var(--surface)"}
                  stroke={esPico || activo ? "var(--surface)" : "var(--brand)"}
                  strokeWidth={esPico || activo ? 2.5 : 2}
                />
                <text x={x(i)} y={h - 8} textAnchor="middle" fontSize={11} fill={activo ? "var(--ink)" : "var(--ink-faint)"}>
                  {d.label}
                </text>
              </g>
            );
          })}

          {iMax >= 0 && (
            <g pointerEvents="none">
              {(() => {
                const texto = `★ $${fmtCompact(data[iMax].ingreso)}`;
                const ancho = texto.length * 6.8 + 16;
                const cx = Math.min(Math.max(x(iMax), ancho / 2 + 2), w - ancho / 2 - 2);
                return (
                  <>
                    <rect x={cx - ancho / 2} y={y(data[iMax].ingreso) - 30} width={ancho} height={19} rx={9.5} fill="var(--brand)" />
                    <text x={cx} y={y(data[iMax].ingreso) - 17} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--accent-ink)">
                      {texto}
                    </text>
                  </>
                );
              })()}
            </g>
          )}

          {data.length > 1 && iUltimo !== iMax && (
            <circle className="chart-pulse" cx={x(iUltimo)} cy={y(data[iUltimo].ingreso)} r={4} fill="none" stroke="var(--brand)" strokeWidth={2} pointerEvents="none" />
          )}

          {hover != null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="var(--ink-faint)"
              strokeWidth={1}
              strokeDasharray="3 3"
              pointerEvents="none"
            />
          )}
        </svg>

        {active && hover != null && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-[136px] rounded-lg border border-line bg-surface/90 px-2.5 py-2 text-[12px] shadow-[var(--shadow-lift)] backdrop-blur-md"
            style={{
              left: Math.min(Math.max(x(hover) - 68, 4), w - 144),
            }}
          >
            <div className="mb-1 flex items-center gap-1 font-semibold">
              {active.label}
              {hover === iMax && <span className="text-[11px] text-accent">★ récord</span>}
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-ink-soft">
                <span className="inline-block h-[3px] w-3 rounded" style={{ background: "var(--brand)" }} />
                Ingreso
              </span>
              <span className="num font-semibold">${fmtMoney(active.ingreso)}</span>
            </div>
            {variacion != null && (
              <div
                className="mt-1 border-t border-line pt-1 text-[11px] font-semibold"
                style={{ color: variacion >= 0 ? "var(--success)" : "var(--danger)" }}
              >
                {variacion >= 0 ? "↑" : "↓"} {Math.round(Math.abs(variacion))}% vs {prev!.label}
              </div>
            )}
          </div>
        )}
      </div>
    </ScrollFade>
  );
}
