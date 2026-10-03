"use client";

import { useEffect, useRef, useState } from "react";
import { fmtCompact } from "@/lib/utils";
import Tooltip from "@/components/tooltip";

export type Trend = { pct: number; goodDirection?: "up" | "down" };

const COMPACT_FROM = 10_000;

/** Anima el valor mostrado de un número a otro (o desde 0 al montar), preservando
 * cualquier prefijo/sufijo no numérico (ej. "US$", "%"). Números grandes (10k+) se
 * animan directo en formato abreviado (90,2k / 1,2M), no dígito por dígito. Si el
 * valor no matchea un patrón numérico, se muestra tal cual, sin animar. */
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

/** Un dígito que gira como el cuentakilómetros de un auto viejo: una tira 0-9 que
 * se desliza hasta el dígito objetivo, de paso visible por los números del medio. */
function DigitRoll({ digit }: { digit: number }) {
  return (
    <span className="odometer-digit">
      <span className="odometer-strip" style={{ transform: `translateY(-${digit * 10}%)` }}>
        {Array.from({ length: 10 }, (_, n) => (
          <span key={n} className="odometer-cell">
            {n}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Igual efecto que useCountUp pero dígito por dígito, cada uno con su propio rodillo.
 * Arranca en 0 al montar y desde ahí anima; en updates siguientes anima desde lo último mostrado. */
function OdometerNumber({ text }: { text: string }) {
  const [display, setDisplay] = useState(() => text.replace(/\d/g, "0"));

  useEffect(() => {
    const raf = requestAnimationFrame(() => setDisplay(text));
    return () => cancelAnimationFrame(raf);
  }, [text]);

  return (
    <>
      {display.split("").map((ch, i) =>
        /\d/.test(ch) ? <DigitRoll key={i} digit={Number(ch)} /> : <span key={i}>{ch}</span>,
      )}
    </>
  );
}

function numeroDe(display: string | number): number | null {
  const m = String(display).match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
  if (!m) return null;
  const n = Number(m[2].replace(/\./g, "").replace(",", "."));
  return Number.isNaN(n) ? null : n;
}

export default function KpiTile({
  label,
  value,
  delta,
  trend,
  destacada,
  recibo,
}: {
  label: string;
  value: string | number;
  delta?: string;
  trend?: Trend;
  destacada?: boolean;
  /** Muescas de talón picado arriba y abajo, como un ticket — para el resumen de comisión. */
  recibo?: boolean;
}) {
  const shown = useCountUp(value);
  // Destello al cambiar el valor (estilo Apple Stocks): verde si sube, rojo suave si baja.
  const [destello, setDestello] = useState<"up" | "down" | null>(null);
  const previo = useRef<number | null>(numeroDe(value));
  useEffect(() => {
    const actual = numeroDe(value);
    const antes = previo.current;
    previo.current = actual;
    if (actual == null || antes == null || actual === antes) return;
    setDestello(actual > antes ? "up" : "down");
    const t = setTimeout(() => setDestello(null), 1400);
    return () => clearTimeout(t);
  }, [value]);
  const borde = bordeTendencia(trend);
  const isCompact = shown !== String(value) && /[KM]$/.test(shown);
  const valueEl = isCompact ? (
    <div
      className="num min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-display text-[26px] font-bold leading-none tracking-tight sm:text-[40px]"
      style={{
        background: "linear-gradient(135deg, var(--ink) 35%, var(--accent))",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
        WebkitTextFillColor: "transparent",
      }}
    >
      {shown}
    </div>
  ) : (
    // El degradé con background-clip:text no atraviesa los rodillos del odómetro (son
    // transforms anidados) — acá va color sólido en vez de degradé, mismo peso visual.
    <div className="num min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-display text-[26px] font-bold leading-none tracking-tight text-ink sm:text-[40px]">
      <OdometerNumber text={shown} />
    </div>
  );
  return (
    <div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
      }}
      className={`spotlight flex h-full min-w-0 flex-col rounded-xl border border-line bg-surface p-4 px-[18px] shadow-[var(--shadow)] transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] ${destacada ? "kpi-featured" : ""} ${destello ? `kpi-flash-${destello}` : ""} ${recibo ? "kpi-recibo" : ""}`}
    >
      {borde && (
        <span
          className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full"
          style={{ background: borde }}
          aria-hidden="true"
        />
      )}
      {recibo && <span className="kpi-recibo-muesca kpi-recibo-muesca-top" aria-hidden="true" />}
      <div className="text-[12px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="mt-2.5 flex items-end justify-between gap-2">
        {isCompact ? <Tooltip label={String(value)}>{valueEl}</Tooltip> : valueEl}
        {trend && <TrendChip trend={trend} />}
      </div>
      {delta && <div className="mt-1 text-[12px] text-ink-soft">{delta}</div>}
      {recibo && <span className="kpi-recibo-muesca kpi-recibo-muesca-bottom" aria-hidden="true" />}
    </div>
  );
}

/** Color del filo superior de la tarjeta según la tendencia (verde bien, rojo mal). */
function bordeTendencia(trend?: Trend) {
  if (!trend || !Number.isFinite(trend.pct) || Math.round(trend.pct) === 0) return null;
  const up = trend.pct > 0;
  const good = (trend.goodDirection ?? "up") === "up" ? up : !up;
  return good ? "var(--success)" : "var(--danger)";
}

function TrendChip({ trend }: { trend: Trend }) {
  const { pct, goodDirection = "up" } = trend;
  if (!Number.isFinite(pct)) return null;
  const flat = Math.round(pct) === 0;
  const up = pct > 0;
  const good = flat ? true : goodDirection === "up" ? up : !up;
  return (
    <span
      className="mb-0.5 flex-none rounded-full px-2 py-1 text-[12px] font-bold leading-none"
      style={{
        background: flat ? "var(--surface-2)" : good ? "var(--success-soft)" : "var(--danger-soft)",
        color: flat ? "var(--ink-faint)" : good ? "var(--success)" : "var(--danger)",
        boxShadow: flat
          ? undefined
          : `inset 0 0 0 1px color-mix(in srgb, ${good ? "var(--success)" : "var(--danger)"} 35%, transparent)`,
      }}
      title="Comparado con el mes anterior"
    >
      {flat ? "→ 0%" : up ? `↑ ${Math.round(pct)}%` : `↓ ${Math.round(Math.abs(pct))}%`}
    </span>
  );
}
