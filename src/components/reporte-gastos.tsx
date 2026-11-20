"use client";

import { useState } from "react";
import type { Finanza } from "@/lib/database.types";
import { currentMonthKey, fmtDate, fmtMoney, iconoCategoria, monthKey, monthLabel } from "@/lib/utils";
import EmptyState, { enfocarForm } from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

// Paleta con tonos bien separados entre sí; funciona en claro y oscuro.
const COLORES = [
  "hsl(152 55% 42%)",
  "hsl(212 70% 55%)",
  "hsl(32 85% 52%)",
  "hsl(340 65% 55%)",
  "hsl(266 55% 60%)",
  "hsl(188 65% 42%)",
  "hsl(52 80% 48%)",
  "hsl(12 70% 55%)",
];
const COLOR_OTRAS = "var(--ink-faint)";
const MAX_SEGMENTOS = 7;

type Categoria = { nombre: string; monto: number; pct: number; color: string; movimientos: Finanza[] };

function nombreMes(mk: string) {
  const t = monthLabel(mk);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function mesAnterior(mk: string) {
  const [y, m] = mk.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function diasDelMes(mk: string) {
  const [y, m] = mk.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Reporte visual de gastos de un mes: dónde se fue la plata, día a día, el detalle por categoría y un resumen en texto. */
export default function ReporteGastos({ finanzas }: { finanzas: Finanza[] }) {
  const gastos = finanzas.filter((f) => f.tipo === "gasto");
  const hoyMes = currentMonthKey();
  const meses = Array.from(
    new Set([hoyMes, ...(gastos.map((f) => monthKey(f.fecha)).filter(Boolean) as string[])]),
  )
    .sort()
    .reverse();
  const [mes, setMes] = useState(hoyMes);
  const [resaltada, setResaltada] = useState<string | null>(null);

  const delMes = gastos.filter((f) => monthKey(f.fecha) === mes);
  const total = delMes.reduce((a, f) => a + Number(f.monto || 0), 0);

  // Categorías ordenadas de mayor a menor; las más chicas se juntan en "Otras" para el gráfico.
  const mapa = new Map<string, Finanza[]>();
  for (const f of delMes) {
    const c = f.categoria?.trim() || "Sin categoría";
    mapa.set(c, [...(mapa.get(c) ?? []), f]);
  }
  const base = Array.from(mapa.entries())
    .map(([nombre, movimientos]) => ({
      nombre,
      movimientos: [...movimientos].sort((a, b) => Number(b.monto) - Number(a.monto)),
      monto: movimientos.reduce((a, f) => a + Number(f.monto || 0), 0),
    }))
    .sort((a, b) => b.monto - a.monto);
  const categorias: Categoria[] = base.map((c, i) => ({
    ...c,
    pct: total > 0 ? (c.monto / total) * 100 : 0,
    color: i < MAX_SEGMENTOS ? COLORES[i] : COLOR_OTRAS,
  }));

  // Gráfico: top categorías + una porción "Otras".
  const principales = categorias.slice(0, MAX_SEGMENTOS);
  const resto = categorias.slice(MAX_SEGMENTOS);
  const segmentos = [
    ...principales.map((c) => ({ nombre: c.nombre, monto: c.monto, color: c.color })),
    ...(resto.length ? [{ nombre: "Otras", monto: resto.reduce((a, c) => a + c.monto, 0), color: COLOR_OTRAS }] : []),
  ];

  // Por día.
  const dias = diasDelMes(mes);
  const porDia = Array.from({ length: dias }, () => 0);
  for (const f of delMes) {
    const d = f.fecha ? Number(f.fecha.slice(8, 10)) : 0;
    if (d >= 1 && d <= dias) porDia[d - 1] += Number(f.monto || 0);
  }
  const maxDia = Math.max(1, ...porDia);
  const esMesActual = mes === hoyMes;
  const diaHoy = new Date().getDate();
  const diasTranscurridos = esMesActual ? diaHoy : dias;
  const promedioDia = total / Math.max(1, diasTranscurridos);
  const diaPico = porDia.indexOf(Math.max(...porDia)) + 1;

  // Mes anterior para comparar.
  const totalAnterior = gastos.filter((f) => monthKey(f.fecha) === mesAnterior(mes)).reduce((a, f) => a + Number(f.monto || 0), 0);

  // Texto resumen.
  const top = categorias[0];
  const mayor = delMes.length ? [...delMes].sort((a, b) => Number(b.monto) - Number(a.monto))[0] : null;
  const frases: string[] = [];
  if (delMes.length > 0 && top) {
    frases.push(
      `${nombreMes(mes)}: gastaste $${fmtMoney(total)} en ${plural(delMes.length, "movimiento", "movimientos")}, repartidos en ${plural(categorias.length, "categoría", "categorías")}.`,
    );
    frases.push(
      `Lo que más gastaste fue ${top.nombre}: $${fmtMoney(top.monto)}, el ${Math.round(top.pct)}% del total.` +
        (categorias[1] ? ` Le siguen ${categorias[1].nombre} ($${fmtMoney(categorias[1].monto)})${categorias[2] ? ` y ${categorias[2].nombre} ($${fmtMoney(categorias[2].monto)})` : ""}.` : ""),
    );
    if (mayor) {
      frases.push(
        `El gasto individual más grande fue “${mayor.descripcion}”, de $${fmtMoney(Number(mayor.monto))}${mayor.fecha ? ` (${fmtDate(mayor.fecha)})` : ""}.`,
      );
    }
    frases.push(
      `En promedio gastás $${fmtMoney(promedioDia)} por día${esMesActual ? " (a hoy)" : ""}; el día más pesado fue el ${diaPico}, con $${fmtMoney(porDia[diaPico - 1])}.`,
    );
    if (totalAnterior > 0) {
      const dif = ((total - totalAnterior) / totalAnterior) * 100;
      const ritmo = esMesActual ? " (ojo: el mes todavía no terminó)" : "";
      frases.push(
        Math.abs(dif) < 1
          ? `Vas igual que ${monthLabel(mesAnterior(mes))} ($${fmtMoney(totalAnterior)}).`
          : `Comparado con ${monthLabel(mesAnterior(mes))} ($${fmtMoney(totalAnterior)}), gastaste ${Math.round(Math.abs(dif))}% ${dif > 0 ? "más" : "menos"}${ritmo}.`,
      );
    }
  }

  // Donut
  const R = 54;
  const C = 2 * Math.PI * R;
  let acumulado = 0;

  return (
    <div className={`${CARD} mt-4`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold">Reporte de gastos</h3>
          <p className="text-[12px] text-ink-faint">A dónde se fue la plata, ordenada por categoría y día.</p>
        </div>
        <select value={mes} onChange={(e) => setMes(e.target.value)} className="input w-auto" aria-label="Mes del reporte">
          {meses.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {delMes.length === 0 ? (
        <EmptyState
          variant="chart"
          title="No hay gastos en este mes"
          subtitle="Cuando cargues gastos, acá se arma el reporte."
          accion={{ label: "Cargar un gasto", onClick: () => enfocarForm("form-movimiento") }}
        />
      ) : (
        <>
          <div className="mb-5 rounded-lg bg-surface-2 px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
            {frases.map((f, i) => (
              <p key={i} className={i === 0 ? "font-semibold text-ink" : "mt-1.5"}>
                {f}
              </p>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] md:items-center">
            <div className="relative mx-auto h-[200px] w-[200px]">
              <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label="Gastos por categoría">
                <circle cx="70" cy="70" r={R} fill="none" stroke="var(--surface-2)" strokeWidth="18" />
                {segmentos.map((s) => {
                  const largo = (s.monto / total) * C;
                  const el = (
                    <circle
                      key={s.nombre}
                      cx="70"
                      cy="70"
                      r={R}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={resaltada === s.nombre ? 22 : 18}
                      strokeDasharray={`${Math.max(0, largo - 1.5)} ${C}`}
                      strokeDashoffset={-acumulado}
                      opacity={resaltada && resaltada !== s.nombre ? 0.25 : 1}
                      style={{ transition: "opacity 0.2s, stroke-width 0.2s" }}
                      onMouseEnter={() => setResaltada(s.nombre)}
                      onMouseLeave={() => setResaltada(null)}
                    />
                  );
                  acumulado += largo;
                  return el;
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                  {resaltada ?? "Total"}
                </span>
                <span className="num font-display text-[22px] font-bold leading-tight">
                  ${fmtMoney(resaltada ? (segmentos.find((s) => s.nombre === resaltada)?.monto ?? 0) : total)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              {segmentos.map((s) => {
                const pct = (s.monto / total) * 100;
                return (
                  <button
                    key={s.nombre}
                    type="button"
                    onMouseEnter={() => setResaltada(s.nombre)}
                    onMouseLeave={() => setResaltada(null)}
                    onClick={() => setResaltada((r) => (r === s.nombre ? null : s.nombre))}
                    className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-2"
                    style={{ opacity: resaltada && resaltada !== s.nombre ? 0.45 : 1 }}
                  >
                    <span className="h-3 w-3 flex-none rounded-sm" style={{ background: s.color }} />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {s.nombre !== "Otras" && <span className="mr-1">{iconoCategoria(s.nombre)}</span>}
                      {s.nombre}
                    </span>
                    <span className="num flex-none text-ink-soft">${fmtMoney(s.monto)}</span>
                    <span className="num w-10 flex-none text-right text-[12px] text-ink-faint">{Math.round(pct)}%</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h4 className="text-[13px] font-semibold">Día por día</h4>
              <span className="text-[12px] text-ink-faint">
                Promedio: <span className="num font-semibold text-ink-soft">${fmtMoney(promedioDia)}</span> por día
              </span>
            </div>
            <div className="flex h-24 items-end gap-[3px]" role="img" aria-label="Gastos por día del mes">
              {porDia.map((m, i) => {
                const futuro = esMesActual && i + 1 > diaHoy;
                return (
                  <div
                    key={i}
                    className="group relative flex h-full flex-1 items-end"
                    title={`${i + 1}: $${fmtMoney(m)}`}
                  >
                    <div
                      className="w-full rounded-t-sm"
                      style={{
                        height: m > 0 ? `${Math.max(6, (m / maxDia) * 100)}%` : "2px",
                        background: m > 0 ? (i + 1 === diaPico ? "var(--danger)" : "var(--accent)") : "var(--line)",
                        opacity: futuro ? 0.3 : 1,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-ink-faint">
              <span>1</span>
              <span>{Math.ceil(dias / 2)}</span>
              <span>{dias}</span>
            </div>
          </div>

          <div className="mt-6">
            <h4 className="mb-2 text-[13px] font-semibold">Detalle por categoría</h4>
            <div className="flex flex-col gap-2">
              {categorias.map((c) => (
                <details key={c.nombre} className="group rounded-lg border border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 text-[13px]">
                    <span className="h-3 w-1 flex-none rounded-full" style={{ background: c.color }} />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      <span className="mr-1">{iconoCategoria(c.nombre)}</span>
                      {c.nombre}
                      <span className="ml-1.5 font-normal text-ink-faint">({c.movimientos.length})</span>
                    </span>
                    <span className="num flex-none font-bold">${fmtMoney(c.monto)}</span>
                    <span className="num w-10 flex-none text-right text-[12px] text-ink-faint">{Math.round(c.pct)}%</span>
                    <span className="flex-none text-ink-faint transition-transform duration-200 group-open:rotate-180" aria-hidden="true">
                      ▾
                    </span>
                  </summary>
                  <div className="border-t border-line px-3 py-1">
                    {c.movimientos.map((f) => (
                      <div key={f.id} className="flex items-center gap-3 border-t border-line py-2 text-[13px] first:border-t-0">
                        <span className="num w-12 flex-none text-[12px] text-ink-faint">{f.fecha ? `${f.fecha.slice(8, 10)}/${f.fecha.slice(5, 7)}` : "—"}</span>
                        <span className="min-w-0 flex-1 truncate">{f.descripcion}</span>
                        <span className="num flex-none font-semibold">${fmtMoney(Number(f.monto))}</span>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
