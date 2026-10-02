"use client";

import { useRefreshEvent } from "@/lib/use-refresh-event";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Finanza, HistoricoMensual, Ingreso } from "@/lib/database.types";
import { fmtMoney, fmtMoneySigned, monthKey, monthLabelShort } from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";
import KpiCarousel from "@/components/kpi-carousel";
import Modal from "@/components/modal";
import { PageSkeleton } from "@/components/skeleton";
import Tooltip from "@/components/tooltip";
import TradingLineChart from "@/components/trading-line-chart";
import ActivityHeatmap from "@/components/activity-heatmap";
import SectionIntro from "@/components/section-intro";
import SectionCover from "@/components/section-cover";
import ScrollFade from "@/components/scroll-fade";
import { Pencil, TrendingUp, ChevronLeft, ChevronRight } from "lucide-react";
import ImportRendimiento from "./import-excel";
import ExportPdf from "./export-pdf";

type Fila = {
  mes: string;
  spread: number;
  cpa: number;
  gastos: number;
  ahorros: number;
  fondeosNuevos: number | null;
  clientesCalificados: number | null;
  comision: number | null;
  notas: string | null;
  fuente: "vivo" | "manual" | "vacio";
};

const emptyForm = {
  ingreso_spread: "",
  ingreso_cpa: "",
  gastos: "",
  ahorros: "",
  fondeos_nuevos: "",
  clientes_calificados: "",
  comision: "",
  notas: "",
};

export default function RendimientoAnualPage() {
  const supabase = createClient();
  useRefreshEvent(load);
  const [userId, setUserId] = useState<string | null>(null);
  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [historico, setHistorico] = useState<HistoricoMensual[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());

  const [editMes, setEditMes] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const [{ data: ing }, { data: fin }, { data: hist }] = await Promise.all([
      supabase.from("ingresos").select("*"),
      supabase.from("finanzas").select("*"),
      supabase.from("historico_mensual").select("*"),
    ]);
    setIngresos(ing ?? []);
    setFinanzas(fin ?? []);
    setHistorico(hist ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const years = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    ingresos.forEach((i) => set.add(Number(i.mes.slice(0, 4))));
    finanzas.forEach((f) => f.fecha && set.add(Number(f.fecha.slice(0, 4))));
    historico.forEach((h) => set.add(Number(h.mes.slice(0, 4))));
    return Array.from(set).sort((a, b) => b - a);
  }, [ingresos, finanzas, historico]);

  function buildFila(mk: string, ingresos: Ingreso[], finanzas: Finanza[], historico: HistoricoMensual[]): Fila {
    const ingresosMes = ingresos.filter((i) => i.mes === mk);
    const finanzasMes = finanzas.filter((f) => monthKey(f.fecha) === mk);
    const hasLive = ingresosMes.length > 0 || finanzasMes.length > 0;
    const hist = historico.find((h) => h.mes === mk);

    if (hasLive) {
      return {
        mes: mk,
        spread: ingresosMes.filter((i) => i.tipo === "spread").reduce((s, i) => s + Number(i.monto_ars || 0), 0),
        cpa: ingresosMes.filter((i) => i.tipo === "cpa").reduce((s, i) => s + Number(i.monto_ars || 0), 0),
        gastos: finanzasMes.filter((f) => f.tipo === "gasto").reduce((s, f) => s + Number(f.monto || 0), 0),
        ahorros: finanzasMes.filter((f) => f.tipo === "ahorro").reduce((s, f) => s + Number(f.monto || 0), 0),
        fondeosNuevos: null,
        clientesCalificados: null,
        comision: null,
        notas: null,
        fuente: "vivo",
      };
    }
    if (hist) {
      return {
        mes: mk,
        spread: Number(hist.ingreso_spread || 0),
        cpa: Number(hist.ingreso_cpa || 0),
        gastos: Number(hist.gastos || 0),
        ahorros: Number(hist.ahorros || 0),
        fondeosNuevos: hist.fondeos_nuevos,
        clientesCalificados: hist.clientes_calificados,
        comision: Number(hist.comision || 0),
        notas: hist.notas,
        fuente: "manual",
      };
    }
    return {
      mes: mk,
      spread: 0,
      cpa: 0,
      gastos: 0,
      ahorros: 0,
      fondeosNuevos: null,
      clientesCalificados: null,
      comision: null,
      notas: null,
      fuente: "vacio",
    };
  }

  const filas: Fila[] = useMemo(() => {
    const out: Fila[] = [];
    for (let m = 1; m <= 12; m++) {
      out.push(buildFila(`${year}-${String(m).padStart(2, "0")}`, ingresos, finanzas, historico));
    }
    return out;
     
  }, [year, ingresos, finanzas, historico]);

  const totalIngreso = filas.reduce((s, f) => s + f.spread + f.cpa, 0);
  const totalGastos = filas.reduce((s, f) => s + f.gastos, 0);
  const totalAhorros = filas.reduce((s, f) => s + f.ahorros, 0);
  const saldo = totalIngreso - totalGastos;

  const filasTodas: Fila[] = useMemo(() => {
    const out: Fila[] = [];
    for (const y of years) {
      for (let m = 1; m <= 12; m++) {
        out.push(buildFila(`${y}-${String(m).padStart(2, "0")}`, ingresos, finanzas, historico));
      }
    }
    return out;
     
  }, [years, ingresos, finanzas, historico]);

  const totalIngresoGeneral = filasTodas.reduce((s, f) => s + f.spread + f.cpa, 0);
  const totalGastosGeneral = filasTodas.reduce((s, f) => s + f.gastos, 0);
  const totalAhorrosGeneral = filasTodas.reduce((s, f) => s + f.ahorros, 0);
  const saldoGeneral = totalIngresoGeneral - totalGastosGeneral;

  function openEdit(mes: string) {
    const hist = historico.find((h) => h.mes === mes);
    setForm({
      ingreso_spread: hist ? String(hist.ingreso_spread) : "",
      ingreso_cpa: hist ? String(hist.ingreso_cpa) : "",
      gastos: hist ? String(hist.gastos) : "",
      ahorros: hist ? String(hist.ahorros) : "",
      fondeos_nuevos: hist ? String(hist.fondeos_nuevos) : "",
      clientes_calificados: hist ? String(hist.clientes_calificados) : "",
      comision: hist ? String(hist.comision) : "",
      notas: hist?.notas ?? "",
    });
    setEditMes(mes);
  }

  async function saveEdit() {
    if (!editMes || !userId) return;
    await supabase.from("historico_mensual").upsert(
      {
        owner_id: userId,
        mes: editMes,
        ingreso_spread: Number(form.ingreso_spread) || 0,
        ingreso_cpa: Number(form.ingreso_cpa) || 0,
        gastos: Number(form.gastos) || 0,
        ahorros: Number(form.ahorros) || 0,
        fondeos_nuevos: Number(form.fondeos_nuevos) || 0,
        clientes_calificados: Number(form.clientes_calificados) || 0,
        comision: Number(form.comision) || 0,
        notas: form.notas || null,
      },
      { onConflict: "owner_id,mes" },
    );
    setEditMes(null);
    load();
  }

  const chartData = filas.map((f) => ({
    label: monthLabelShort(f.mes),
    ingreso: f.spread + f.cpa,
  }));

  const fechasAnio = useMemo(() => {
    const enElAnio = (f: string | null) => f && f.slice(0, 4) === String(year);
    return [...ingresos.map((i) => i.fecha), ...finanzas.map((f) => f.fecha)].filter(enElAnio);
  }, [ingresos, finanzas, year]);

  return (
    <section className="animate-in theme-rendimiento">
      <SectionIntro
        id="rendimiento"
        title="Tu año completo"
        tips={[
          "Los meses con carga día a día (Finanzas) se calculan solos, en vivo.",
          "Para meses viejos o de antes de usar la app, cargalos a mano o importalos de un Excel.",
          "Exportá el año en PDF para mandarte (o mandarle a alguien) un resumen prolijo.",
        ]}
      />
      <SectionCover
        Icon={TrendingUp}
        title="Rendimiento anual"
        subtitle="Mes a mes, todo el año. Los meses sin carga día a día podés completarlos a mano o importarlos."
        actions={
          <>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setYear((y) => years[years.indexOf(y) + 1] ?? y)}
                disabled={years.indexOf(year) >= years.length - 1}
                className="icon-btn flex-none disabled:opacity-30"
                aria-label="Año anterior"
                title="Año anterior"
              >
                <ChevronLeft size={15} strokeWidth={2} />
              </button>
              <span className="num w-[52px] text-center text-[13px] font-semibold">{year}</span>
              <button
                type="button"
                onClick={() => setYear((y) => years[years.indexOf(y) - 1] ?? y)}
                disabled={years.indexOf(year) <= 0}
                className="icon-btn flex-none disabled:opacity-30"
                aria-label="Año siguiente"
                title="Año siguiente"
              >
                <ChevronRight size={15} strokeWidth={2} />
              </button>
            </div>
            <ExportPdf
              year={year}
              filas={filas}
              totalIngreso={totalIngreso}
              totalGastos={totalGastos}
              totalAhorros={totalAhorros}
              saldo={saldo}
            />
            {userId && <ImportRendimiento userId={userId} onDone={load} />}
          </>
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : (
        <>
          <div className="glow-card mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
            <h3 className="mb-3 text-[15px] font-semibold">
              Resultados generales <span className="font-normal text-ink-faint">— todos los años</span>
            </h3>
            <KpiCarousel>
              <KpiTile label="Ingreso total" value={"$" + fmtMoney(totalIngresoGeneral)} />
              <KpiTile label="Gastos" value={"$" + fmtMoney(totalGastosGeneral)} />
              <KpiTile label="Ahorro" value={"$" + fmtMoney(totalAhorrosGeneral)} />
              <KpiTile
                label="Saldo"
                value={fmtMoneySigned(saldoGeneral)}
                delta={saldoGeneral >= 0 ? "Positivo" : "Negativo"}
              />
            </KpiCarousel>
          </div>

          <h3 className="mb-3 font-display text-[18px] font-semibold">Resultados {year}</h3>

          <KpiCarousel className="mb-5">
            <KpiTile label={`Ingreso total ${year}`} value={"$" + fmtMoney(totalIngreso)} destacada />
            <KpiTile label={`Gastos ${year}`} value={"$" + fmtMoney(totalGastos)} />
            <KpiTile label={`Ahorro ${year}`} value={"$" + fmtMoney(totalAhorros)} />
            <KpiTile
              label={`Saldo ${year}`}
              value={fmtMoneySigned(saldo)}
              delta={saldo >= 0 ? "Positivo" : "Negativo"}
            />
          </KpiCarousel>

          <div className="glow-card mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
            <h3 className="mb-3 text-[15px] font-semibold">Progreso del ingreso por mes</h3>
            <p className="mb-3 -mt-2 text-[12px] text-ink-soft">Los gastos se ven en el detalle de abajo, en &ldquo;División por mes&rdquo;.</p>
            <TradingLineChart data={chartData} />
          </div>

          {fechasAnio.length > 0 && (
            <div className="glow-card mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <h3 className="mb-3 text-[15px] font-semibold">Actividad — {year} de un vistazo</h3>
              <ActivityHeatmap
                dates={fechasAnio}
                weeks={53}
                endDate={year === new Date().getFullYear() ? undefined : `${year}-12-31`}
                unidad="movimiento"
                rangeLabel={`Año ${year}`}
              />
            </div>
          )}

          <div className="glow-card rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
            <div className="border-b border-line p-[18px]">
              <h3 className="text-[15px] font-semibold">División por mes — {year}</h3>
              <div className="mt-0.5 text-[12px] text-ink-soft">
                &ldquo;En vivo&rdquo; = cargado día a día en Finanzas. &ldquo;Manual&rdquo; = cargado o
                importado acá para completar el histórico.
              </div>
            </div>
            <ScrollFade className="hidden sm:block" innerClassName="border-t border-line">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <Th>Mes</Th>
                    <Th>Spread</Th>
                    <Th>CPA</Th>
                    <Th>Ingreso total</Th>
                    <Th>Gastos</Th>
                    <Th>Ahorros</Th>
                    <Th>Fondeos</Th>
                    <Th>Calif.</Th>
                    <Th>Fuente</Th>
                    <Th></Th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.mes} className="border-t border-line hover:bg-surface-2">
                      <Td className="font-semibold">{monthLabelShort(f.mes)}</Td>
                      <Td className="num">${fmtMoney(f.spread)}</Td>
                      <Td className="num">${fmtMoney(f.cpa)}</Td>
                      <Td className="num font-semibold">${fmtMoney(f.spread + f.cpa)}</Td>
                      <Td className="num" style={{ color: "var(--danger)" }}>
                        ${fmtMoney(f.gastos)}
                      </Td>
                      <Td className="num">${fmtMoney(f.ahorros)}</Td>
                      <Td className="text-ink-faint">{f.fondeosNuevos ?? "—"}</Td>
                      <Td className="text-ink-faint">{f.clientesCalificados ?? "—"}</Td>
                      <Td>
                        <FuenteBadge fuente={f.fuente} />
                      </Td>
                      <Td>
                        {f.fuente !== "vivo" && (
                          <Tooltip label="Cargar / editar">
                            <button onClick={() => openEdit(f.mes)} className="icon-btn">
                              <Pencil size={14} strokeWidth={2} />
                            </button>
                          </Tooltip>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollFade>

            <div className="flex flex-col gap-2 border-t border-line p-[18px] sm:hidden">
              {filas.map((f) => (
                <div key={f.mes} className="rounded-lg border border-line p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{monthLabelShort(f.mes)}</span>
                    <div className="flex items-center gap-1.5">
                      <FuenteBadge fuente={f.fuente} />
                      {f.fuente !== "vivo" && (
                        <Tooltip label="Cargar / editar">
                          <button onClick={() => openEdit(f.mes)} className="icon-btn">
                            <Pencil size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                  <div className="mt-1.5 text-[12px] text-ink-soft">
                    Spread ${fmtMoney(f.spread)} · CPA ${fmtMoney(f.cpa)} ·{" "}
                    <span className="font-semibold text-ink">Total ${fmtMoney(f.spread + f.cpa)}</span>
                  </div>
                  <div className="mt-1 text-[12px]">
                    <span style={{ color: "var(--danger)" }}>Gastos ${fmtMoney(f.gastos)}</span>
                    {" · "}
                    <span>Ahorros ${fmtMoney(f.ahorros)}</span>
                  </div>
                  {(f.fondeosNuevos != null || f.clientesCalificados != null) && (
                    <div className="mt-1 text-[12px] text-ink-faint">
                      Fondeos {f.fondeosNuevos ?? "—"} · Calif. {f.clientesCalificados ?? "—"}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Modal
        open={!!editMes}
        title={editMes ? `Cargar ${monthLabelShort(editMes)} ${year}` : ""}
        onClose={() => setEditMes(null)}
      >
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Ingreso Spread (ARS)">
            <input
              type="number"
              value={form.ingreso_spread}
              onChange={(e) => setForm({ ...form, ingreso_spread: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Ingreso CPA (ARS)">
            <input
              type="number"
              value={form.ingreso_cpa}
              onChange={(e) => setForm({ ...form, ingreso_cpa: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Gastos (ARS)">
            <input
              type="number"
              value={form.gastos}
              onChange={(e) => setForm({ ...form, gastos: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Ahorros (ARS)">
            <input
              type="number"
              value={form.ahorros}
              onChange={(e) => setForm({ ...form, ahorros: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Fondeos nuevos">
            <input
              type="number"
              value={form.fondeos_nuevos}
              onChange={(e) => setForm({ ...form, fondeos_nuevos: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Clientes calificados">
            <input
              type="number"
              value={form.clientes_calificados}
              onChange={(e) => setForm({ ...form, clientes_calificados: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Comisión cobrada (USD)">
            <input
              type="number"
              value={form.comision}
              onChange={(e) => setForm({ ...form, comision: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Notas" className="col-span-2">
            <input
              value={form.notas}
              onChange={(e) => setForm({ ...form, notas: e.target.value })}
              className="input"
              placeholder="Opcional"
            />
          </Field>
        </div>
        <div className="mt-5 flex justify-between">
          <button onClick={() => setEditMes(null)} className="btn-ghost">
            Cancelar
          </button>
          <button onClick={saveEdit} className="btn-primary">
            Guardar
          </button>
        </div>
      </Modal>
    </section>
  );
}

function FuenteBadge({ fuente }: { fuente: Fila["fuente"] }) {
  if (fuente === "vivo") {
    return (
      <span className="whitespace-nowrap rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
        En vivo
      </span>
    );
  }
  if (fuente === "manual") {
    return (
      <span className="whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
        Manual
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink-faint">
      Sin datos
    </span>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">{children}</th>;
}

function Td({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <td className={`whitespace-nowrap px-3.5 py-2.5 align-middle ${className}`} style={style}>
      {children}
    </td>
  );
}
