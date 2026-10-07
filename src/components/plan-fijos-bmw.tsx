"use client";

import { useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GastoFijo, PlanBmw } from "@/lib/database.types";
import { fmtMoney, monthKey, monthLabel } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { useUndoDelete } from "@/lib/use-undo-delete";
import UndoToast from "@/components/undo-toast";
import ProgressBar from "@/components/progress-bar";
import Tooltip from "@/components/tooltip";
import EmptyState, { enfocarForm } from "@/components/empty-state";

type Situacion = "actual" | "nuevo";
type Aplica = GastoFijo["aplica"];

const APLICA_LABEL: Record<Aplica, string> = {
  ambas: "En las dos situaciones",
  actual: "Solo situación actual",
  nuevo: "Solo con el depto nuevo",
};

const ESCENARIOS = [
  { nombre: "Mes malo", monto: 800 },
  { nombre: "Promedio", monto: 2200 },
  { nombre: "Mes bueno", monto: 3700 },
];

const PLAN_DEFAULT = { precio: 28900, meses_colchon: 3, pct_anticipo: 40, ahorro_mensual: 1500, ahorrado_inicial: 0 };

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

const usd = (n: number) => `USD ${fmtMoney(n)}`;

/** Meses (redondeados hacia arriba) para juntar `faltante` ahorrando `mensual` por mes. */
function mesesPara(faltante: number, mensual: number) {
  if (faltante <= 0) return 0;
  if (mensual <= 0) return null;
  return Math.ceil(faltante / mensual);
}

function textoMeses(m: number | null) {
  if (m === null) return "—";
  if (m === 0) return "¡Lograda!";
  return `${m} mes${m === 1 ? "" : "es"}`;
}

function textoFecha(m: number | null) {
  if (m === null) return "—";
  if (m === 0) return "Hoy";
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + m);
  return d.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
}

/** Campo numérico que guarda al salir del campo (o con Enter), no en cada tecla. */
function NumInput({ value, onCommit, step = 1, min = 0 }: { value: number; onCommit: (n: number) => void; step?: number; min?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  function commit() {
    if (draft === null) return;
    const n = Number(draft);
    setDraft(null);
    if (Number.isFinite(n) && n >= min && n !== value) onCommit(n);
  }
  return (
    <input
      type="number"
      step={step}
      min={min}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="input"
    />
  );
}

function Campo({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}

/** Gastos fijos mensuales (alquiler, internet…) y plan de ahorro para el auto. */
export default function PlanFijosBmw({
  userId,
  usdRate,
  onUsdRate,
  vista,
  ahorros,
  pendienteArs,
  metaBmw,
  onIrAMetas,
}: {
  userId: string;
  usdRate: number;
  onUsdRate: (n: number) => void;
  vista: "fijos" | "bmw";
  /** Nombre de la meta "BMW" de Gastos y ahorros (null si todavía no existe). */
  metaBmw: string | null;
  /** Lleva a la sección de metas de "Gastos y ahorros". */
  onIrAMetas: () => void;
  /** Lo asignado a esa meta (en pesos). */
  ahorros: { fecha: string | null; monto: number }[];
  /** Retiros de esa meta que todavía no devolviste (en pesos). */
  pendienteArs: number;
}) {
  const supabase = createClient();
  const notify = useToast();
  const { toast, scheduleDelete, undo } = useUndoDelete();
  const [cargado, setCargado] = useState(false);
  const [fijos, setFijos] = useState<GastoFijo[]>([]);
  const [plan, setPlan] = useState<Omit<PlanBmw, "owner_id" | "updated_at"> & { situacion: Situacion }>({
    ...PLAN_DEFAULT,
    situacion: "actual",
  });

  const [form, setForm] = useState({ nombre: "", monto: "", moneda: "ARS" as "ARS" | "USD", aplica: "ambas" as Aplica });
  const [editId, setEditId] = useState<string | null>(null);

  async function load() {
    const [{ data: f, error }, { data: p }] = await Promise.all([
      supabase.from("gastos_fijos").select("*").eq("owner_id", userId).order("created_at"),
      supabase.from("plan_bmw").select("*").eq("owner_id", userId).maybeSingle(),
    ]);
    if (error && /gastos_fijos/.test(error.message)) notify("Falta activar esta función en la base (migración 064).", "error");
    setFijos(f ?? []);
    if (p) {
      setPlan({
        precio: Number(p.precio),
        meses_colchon: Number(p.meses_colchon),
        pct_anticipo: Number(p.pct_anticipo),
        ahorro_mensual: Number(p.ahorro_mensual),
        ahorrado_inicial: Number(p.ahorrado_inicial),
        situacion: p.situacion,
      });
    }
    setCargado(true);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function guardarPlan(cambios: Partial<typeof plan>) {
    const next = { ...plan, ...cambios };
    setPlan(next);
    const { error } = await supabase.from("plan_bmw").upsert({ ...next, owner_id: userId, updated_at: new Date().toISOString() });
    if (error) notify("No pudimos guardar el cambio. Probá de nuevo.", "error");
  }

  // ---- gastos fijos ----
  const aUsd = (g: Pick<GastoFijo, "monto" | "moneda">) => (g.moneda === "USD" ? Number(g.monto) : Number(g.monto) / (usdRate || 1));
  const cuenta = (g: GastoFijo, s: Situacion) => g.aplica === "ambas" || g.aplica === s;
  const totalPara = (s: Situacion) => fijos.filter((g) => cuenta(g, s)).reduce((acc, g) => acc + aUsd(g), 0);
  const totalActual = totalPara("actual");
  const totalNuevo = totalPara("nuevo");
  const totalFijos = plan.situacion === "actual" ? totalActual : totalNuevo;

  async function guardarFijo(e: React.FormEvent) {
    e.preventDefault();
    const monto = Number(form.monto);
    if (!form.nombre.trim() || !(monto >= 0) || form.monto === "") return;
    const fila = { nombre: form.nombre.trim(), monto, moneda: form.moneda, aplica: form.aplica };
    const { error } = editId
      ? await supabase.from("gastos_fijos").update(fila).eq("id", editId)
      : await supabase.from("gastos_fijos").insert({ ...fila, owner_id: userId });
    if (error) {
      notify(/gastos_fijos/.test(error.message) ? "Falta activar esta función en la base (migración 064)." : "No pudimos guardar. Probá de nuevo.", "error");
      return;
    }
    notify(editId ? "Gasto fijo actualizado" : "Gasto fijo agregado");
    setForm({ nombre: "", monto: "", moneda: form.moneda, aplica: "ambas" });
    setEditId(null);
    load();
  }

  function editarFijo(g: GastoFijo) {
    setEditId(g.id);
    setForm({ nombre: g.nombre, monto: String(g.monto), moneda: g.moneda, aplica: g.aplica });
  }

  function borrarFijo(g: GastoFijo) {
    setFijos((prev) => prev.filter((x) => x.id !== g.id));
    if (editId === g.id) {
      setEditId(null);
      setForm({ nombre: "", monto: "", moneda: "ARS", aplica: "ambas" });
    }
    scheduleDelete(
      `Eliminaste "${g.nombre}"`,
      async () => {
        await supabase.from("gastos_fijos").delete().eq("id", g.id);
      },
      () => load(),
    );
  }

  // ---- plan BMW ----
  // El ahorro sale de lo asignado a la meta BMW en "Gastos y ahorros" (convertido a USD con
  // la cotización), menos lo retirado sin devolver, más lo que ya tenías antes de usar la app.
  const ahorroRegistradoUsd = (ahorros.reduce((acc, a) => acc + Number(a.monto), 0) - pendienteArs) / (usdRate || 1);
  const totalAhorrado = plan.ahorrado_inicial + Math.max(0, ahorroRegistradoUsd);
  const porMes = Object.entries(
    ahorros.reduce<Record<string, number>>((acc, a) => {
      const mk = monthKey(a.fecha);
      if (mk) acc[mk] = (acc[mk] ?? 0) + Number(a.monto);
      return acc;
    }, {}),
  ).sort((x, y) => (x[0] < y[0] ? 1 : -1));
  const colchon = plan.meses_colchon * totalFijos;
  const anticipo = (plan.precio * plan.pct_anticipo) / 100;
  const enColchon = Math.min(colchon, totalAhorrado);
  const enAnticipo = Math.min(anticipo, Math.max(0, totalAhorrado - colchon));
  const pctColchon = colchon > 0 ? Math.round((enColchon / colchon) * 100) : 0;
  const pctAnticipo = anticipo > 0 ? Math.round((enAnticipo / anticipo) * 100) : 0;
  const mesesColchon = mesesPara(colchon - totalAhorrado, plan.ahorro_mensual);
  const mesesAnticipo = mesesPara(colchon + anticipo - totalAhorrado, plan.ahorro_mensual);

  if (!cargado) return <div className={`${CARD} text-[13px] text-ink-faint`}>Cargando…</div>;

  const selectorSituacion = (
    <div className="inline-flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
      {(
        [
          ["actual", "Situación actual"],
          ["nuevo", "Con el depto nuevo"],
        ] as [Situacion, string][]
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => plan.situacion !== id && guardarPlan({ situacion: id })}
          className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${plan.situacion === id ? "bg-surface text-accent shadow-sm" : "text-ink-soft"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (vista === "fijos") {
    return (
      <div className="flex flex-col gap-4">
        <div className={`${CARD} flex flex-wrap items-end justify-between gap-4`}>
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wide text-ink-faint">Total mensual de gastos fijos</div>
            <div className="num mt-1 font-display text-[34px] font-bold leading-none">{usd(totalFijos)}</div>
            <div className="mt-1.5 text-[12px] text-ink-soft">
              Actual: {usd(totalActual)} · Con depto nuevo: {usd(totalNuevo)} ·{" "}
              {totalNuevo === totalActual
                ? "sin diferencia"
                : `${totalNuevo > totalActual ? "+" : "−"}${usd(Math.abs(totalNuevo - totalActual))} por mes`}
            </div>
          </div>
          <Campo label="Cotización del dólar (1 USD = $ ARS)" className="w-full sm:w-56">
            <NumInput value={usdRate} onCommit={(n) => n > 0 && onUsdRate(n)} />
          </Campo>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectorSituacion}
          <span className="text-[12px] text-ink-faint">Cambia qué gastos cuentan en el total (y en el plan del auto).</span>
        </div>

        <form id="form-fijo" onSubmit={guardarFijo} className={`${CARD} grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] items-end gap-2.5`}>
          <Campo label="Nombre">
            <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Alquiler, internet, luz…" className="input" required />
          </Campo>
          <Campo label="Monto">
            <input type="number" step="0.01" min="0" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} className="input" required />
          </Campo>
          <Campo label="Moneda">
            <select value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value as "ARS" | "USD" })} className="input">
              <option value="ARS">Pesos (ARS)</option>
              <option value="USD">Dólares (USD)</option>
            </select>
          </Campo>
          <Campo label="Cuenta en">
            <select value={form.aplica} onChange={(e) => setForm({ ...form, aplica: e.target.value as Aplica })} className="input">
              {(Object.keys(APLICA_LABEL) as Aplica[]).map((k) => (
                <option key={k} value={k}>
                  {APLICA_LABEL[k]}
                </option>
              ))}
            </select>
          </Campo>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary flex-1">
              {editId ? "Guardar cambios" : "Agregar gasto fijo"}
            </button>
            {editId && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setEditId(null);
                  setForm({ nombre: "", monto: "", moneda: "ARS", aplica: "ambas" });
                }}
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div className={`${CARD} p-0`}>
          {fijos.length === 0 ? (
            <EmptyState
              variant="wallet"
              title="Todavía no cargaste gastos fijos"
              subtitle="Alquiler, internet, luz… con el total mensual armamos tu colchón."
              accion={{ label: "Cargar mi primer gasto fijo", onClick: () => enfocarForm("form-fijo") }}
            />
          ) : (
            fijos.map((g) => {
              const activo = cuenta(g, plan.situacion);
              return (
                <div key={g.id} className={`flex items-center gap-3 border-t border-line px-[18px] py-3 first:border-t-0 ${activo ? "" : "opacity-50"}`}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{g.nombre}</div>
                    <div className="text-[12px] text-ink-faint">
                      {APLICA_LABEL[g.aplica]}
                      {!activo && " · no cuenta en esta situación"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-[14px] font-bold">
                      {g.moneda === "USD" ? usd(Number(g.monto)) : `$${fmtMoney(Number(g.monto))}`}
                    </div>
                    {g.moneda === "ARS" && <div className="num text-[12px] text-ink-faint">≈ {usd(aUsd(g))}</div>}
                  </div>
                  <div className="flex flex-none gap-1">
                    <Tooltip label="Editar">
                      <button onClick={() => editarFijo(g)} className="icon-btn">
                        <Pencil size={14} strokeWidth={2} />
                      </button>
                    </Tooltip>
                    <Tooltip label="Eliminar">
                      <button onClick={() => borrarFijo(g)} className="icon-btn text-danger">
                        <Trash2 size={14} strokeWidth={2} />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <UndoToast label={toast} onUndo={undo} />
      </div>
    );
  }

  // ---- vista BMW ----
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {selectorSituacion}
        <span className="text-[12px] text-ink-faint">El colchón usa los gastos fijos de esta situación ({usd(totalFijos)} por mes).</span>
      </div>

      <div className={`${CARD} grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5`}>
        <Campo label="Precio del auto (USD)">
          <NumInput value={plan.precio} onCommit={(n) => guardarPlan({ precio: n })} />
        </Campo>
        <Campo label="Colchón (meses de gastos fijos)">
          <NumInput value={plan.meses_colchon} step={0.5} onCommit={(n) => guardarPlan({ meses_colchon: n })} />
        </Campo>
        <Campo label="Anticipo (% del precio)">
          <NumInput value={plan.pct_anticipo} onCommit={(n) => guardarPlan({ pct_anticipo: n })} />
        </Campo>
        <Campo label="Ahorro por mes (USD)">
          <NumInput value={plan.ahorro_mensual} onCommit={(n) => guardarPlan({ ahorro_mensual: n })} />
        </Campo>
        <Campo label="Ahorro previo fuera de la app (USD)">
          <NumInput value={plan.ahorrado_inicial} onCommit={(n) => guardarPlan({ ahorrado_inicial: n })} />
        </Campo>
      </div>

      <div className={CARD}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[15px] font-semibold">Plan de ahorro BMW X1</h3>
          <span className="num text-[13px] text-ink-soft">
            Llevás ahorrado <b className="text-ink">{usd(totalAhorrado)}</b> de {usd(colchon + anticipo)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Meta
            paso="1"
            titulo="Colchón de emergencia"
            detalle={`${plan.meses_colchon} meses × ${usd(totalFijos)}`}
            actual={enColchon}
            objetivo={colchon}
            pct={pctColchon}
            meses={mesesColchon}
          />
          <Meta
            paso="2"
            titulo="Anticipo del auto"
            detalle={`${plan.pct_anticipo}% de ${usd(plan.precio)}`}
            actual={enAnticipo}
            objetivo={anticipo}
            pct={pctAnticipo}
            meses={mesesAnticipo}
          />
        </div>
        {colchon === 0 && (
          <p className="mt-3 text-[12px] text-warn">Todavía no hay gastos fijos en esta situación, así que el colchón da cero. Cargalos en la pestaña “Gastos fijos”.</p>
        )}
      </div>

      <div className={CARD}>
        <h3 className="mb-3 text-[15px] font-semibold">¿Y si ahorro más o menos?</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-wide text-ink-faint">
                <th className="py-1.5 pr-3 font-semibold">Escenario</th>
                <th className="py-1.5 pr-3 font-semibold">Por mes</th>
                <th className="py-1.5 pr-3 font-semibold">Colchón</th>
                <th className="py-1.5 font-semibold">Colchón + anticipo</th>
              </tr>
            </thead>
            <tbody>
              {[...ESCENARIOS, { nombre: "Tu ahorro actual", monto: plan.ahorro_mensual }].map((e, i) => {
                const mc = mesesPara(colchon - totalAhorrado, e.monto);
                const ma = mesesPara(colchon + anticipo - totalAhorrado, e.monto);
                return (
                  <tr key={i} className={`border-t border-line ${i === ESCENARIOS.length ? "font-semibold" : ""}`}>
                    <td className="py-2 pr-3">{e.nombre}</td>
                    <td className="num py-2 pr-3">{usd(e.monto)}</td>
                    <td className="py-2 pr-3">
                      {textoMeses(mc)}
                      <span className="block text-[11px] font-normal text-ink-faint">{textoFecha(mc)}</span>
                    </td>
                    <td className="py-2">
                      {textoMeses(ma)}
                      <span className="block text-[11px] font-normal text-ink-faint">{textoFecha(ma)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className={CARD}>
        <h3 className="mb-1 text-[15px] font-semibold">Tu ahorro mes a mes</h3>
        <p className="mb-3 text-[12px] text-ink-faint">
          {metaBmw
            ? `Cuenta lo que asignás a tu meta “${metaBmw}” en “Gastos y ahorros” (botón “Asignar desde ahorro”) — no hay que cargarlo dos veces. Se convierte a USD con la cotización de la pestaña “Gastos fijos”.`
            : "Todavía no hay una meta llamada “BMW”."}
        </p>
        {!metaBmw ? (
          <EmptyState
            variant="chart"
            title="Todavía no hay una meta BMW"
            subtitle="Creá una meta con “BMW” en el nombre (por ejemplo “BMW X1”) y asignale ahorro: ese monto es el que cuenta acá."
            accion={{ label: "Crear la meta BMW", onClick: onIrAMetas }}
          />
        ) : porMes.length === 0 ? (
          <EmptyState
            variant="chart"
            title={`Todavía no asignaste ahorro a “${metaBmw}”`}
            subtitle="Usá “Asignar desde ahorro” en la meta y acá se arma tu avance mes a mes."
            accion={{ label: "Ir a mis metas", onClick: onIrAMetas }}
          />
        ) : (
          <div className="flex flex-col">
            {porMes.map(([mk, monto]) => (
              <div key={mk} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                <span className="flex-1 text-[13px] capitalize">{monthLabel(mk)}</span>
                <span className="num text-[12px] text-ink-faint">${fmtMoney(monto)}</span>
                <span className="num text-[13px] font-bold text-success">+{usd(monto / (usdRate || 1))}</span>
              </div>
            ))}
            {pendienteArs > 0 && (
              <div className="flex items-center gap-3 border-t border-line py-2">
                <span className="flex-1 text-[13px]">Retirado sin devolver</span>
                <span className="num text-[13px] font-bold text-danger">−{usd(pendienteArs / (usdRate || 1))}</span>
              </div>
            )}
          </div>
        )}
      </div>
      <UndoToast label={toast} onUndo={undo} />
    </div>
  );
}

function Meta({
  paso,
  titulo,
  detalle,
  actual,
  objetivo,
  pct,
  meses,
}: {
  paso: string;
  titulo: string;
  detalle: string;
  actual: number;
  objetivo: number;
  pct: number;
  meses: number | null;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[14px] font-semibold">
          <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-[11px] text-accent">{paso}</span>
          {titulo}
        </span>
        <span className="num text-[13px] font-semibold text-accent">{pct}%</span>
      </div>
      <div className="mb-1.5 text-[12px] text-ink-faint">{detalle}</div>
      <ProgressBar pct={pct} />
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[12px] text-ink-soft">
        <span className="num">
          {usd(actual)} de {usd(objetivo)}
        </span>
        <span>
          {textoMeses(meses)}
          {meses !== null && meses > 0 && ` · ${textoFecha(meses)}`}
        </span>
      </div>
    </div>
  );
}
