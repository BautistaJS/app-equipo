"use client";

import { useEffect, useState } from "react";
import { BellRing, Check, Pencil, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { InversionAporte } from "@/lib/database.types";
import { currentMonthKey, monthLabel } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

const PLAN = [
  { activo: "BTC", nombre: "Bitcoin", simbolo: "BTCUSDT", mensual: 100 },
  { activo: "UNI", nombre: "Uniswap", simbolo: "UNIUSDT", mensual: 50 },
  { activo: "SP500", nombre: "S&P 500", simbolo: "SP500", mensual: 40 },
] as const;
type Activo = (typeof PLAN)[number]["activo"];
type Precios = Record<Activo, number | null>;

const usd = (n: number) => (n < 0 ? "-" : "") + "US$ " + Math.abs(n).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (ganancia: number, invertido: number) =>
  invertido > 0 ? `${ganancia >= 0 ? "+" : ""}${((ganancia / invertido) * 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })}%` : "—";
const color = (n: number) => (n >= 0 ? "text-success" : "text-danger");
/** Acepta "1.250,50", "1250.50" o "1250". */
function numero(texto: string) {
  let t = texto.replace(/[^\d.,]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return t ? Number(t) : NaN;
}

export default function Inversiones({ userId }: { userId: string }) {
  const supabase = createClient();
  const notify = useToast();
  const [aportes, setAportes] = useState<InversionAporte[] | null>(null);
  const [falla, setFalla] = useState(false);
  const [precios, setPrecios] = useState<Precios | null>(null);
  const [actualizado, setActualizado] = useState("");
  const [editando, setEditando] = useState<Activo | null>(null);
  const [form, setForm] = useState({ invertido: "", valor: "" });
  const [guardando, setGuardando] = useState(false);

  async function traerAportes() {
    const { data, error } = await supabase.from("inversion_aportes").select("*").eq("owner_id", userId);
    setFalla(!!error);
    setAportes(data ?? []);
  }

  async function traerPrecios() {
    try {
      const r = await fetch("/api/precios", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setPrecios(await r.json());
      setActualizado(new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }));
    } catch {
      setPrecios({ BTC: null, UNI: null, SP500: null });
    }
  }

  useEffect(() => {
    traerAportes();
    traerPrecios();
    const cada = setInterval(traerPrecios, 60_000);
    return () => clearInterval(cada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  if (!aportes) return <div className={CARD}>Cargando…</div>;
  if (falla) return <div className={CARD}>No se pudieron leer tus inversiones. Falta correr la migración 088 en Supabase.</div>;

  const mes = currentMonthKey();
  const filas = PLAN.map((p) => {
    const suyos = aportes.filter((a) => a.activo === p.activo);
    const invertido = suyos.reduce((s, a) => s + Number(a.monto), 0);
    const unidades = suyos.reduce((s, a) => s + Number(a.unidades), 0);
    const precio = precios?.[p.activo] ?? null;
    const valor = precio === null ? null : unidades * precio;
    return { ...p, invertido, unidades, precio, valor, hecho: suyos.some((a) => a.mes === mes) };
  });
  const pendientes = filas.filter((f) => !f.hecho);
  const totalInvertido = filas.reduce((s, f) => s + f.invertido, 0);
  // Sin el precio de algún activo con plata puesta no hay total: sería engañoso.
  const totalValor = filas.some((f) => f.unidades && f.valor === null) ? null : filas.reduce((s, f) => s + (f.valor ?? 0), 0);
  const ganancia = totalValor === null ? null : totalValor - totalInvertido;

  async function marcarMes(lista: typeof filas) {
    if (lista.some((f) => !f.precio)) return notify("Todavía no llegó el precio. Probá en un momento.", "error");
    setGuardando(true);
    const { error } = await supabase.from("inversion_aportes").upsert(
      lista.map((f) => ({ owner_id: userId, activo: f.activo, mes, monto: f.mensual, unidades: f.mensual / f.precio! })),
    );
    if (error) notify("No pudimos guardarlo.", "error");
    else notify("Anotado.");
    await traerAportes();
    setGuardando(false);
  }

  async function deshacer(activo: Activo) {
    const { error } = await supabase.from("inversion_aportes").delete().eq("owner_id", userId).eq("activo", activo).eq("mes", mes);
    if (error) notify("No pudimos deshacerlo.", "error");
    await traerAportes();
  }

  /** Cargás los totales como los ves en tu plataforma; la diferencia con los aportes mensuales queda como "inicial". */
  async function guardarTotales(f: (typeof filas)[number]) {
    const invertido = numero(form.invertido);
    const valor = numero(form.valor);
    if (!(invertido >= 0) || !(valor >= 0)) return notify("Completá los dos montos.", "error");
    if (!f.precio) return notify("Todavía no llegó el precio. Probá en un momento.", "error");
    setGuardando(true);
    const mensuales = (aportes ?? []).filter((a) => a.activo === f.activo && a.mes !== "inicial");
    const { error } = await supabase.from("inversion_aportes").upsert({
      owner_id: userId,
      activo: f.activo,
      mes: "inicial",
      monto: invertido - mensuales.reduce((s, a) => s + Number(a.monto), 0),
      unidades: valor / f.precio - mensuales.reduce((s, a) => s + Number(a.unidades), 0),
    });
    if (error) notify("No pudimos guardarlo.", "error");
    else {
      notify("Guardado.");
      setEditando(null);
    }
    await traerAportes();
    setGuardando(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={`${CARD} flex flex-wrap items-center gap-3 ${pendientes.length ? "border-warn bg-warn-soft" : ""}`}>
        {pendientes.length ? <BellRing size={20} className="flex-none text-warn" /> : <Check size={20} className="flex-none text-success" />}
        <p className="min-w-0 flex-1 text-[14px] font-semibold">
          {pendientes.length
            ? `Te falta invertir en ${monthLabel(mes).toLowerCase()}: ${pendientes.map((f) => `US$${f.mensual} en ${f.nombre}`).join(", ")}.`
            : `Ya invertiste todo lo de ${monthLabel(mes).toLowerCase()}.`}
        </p>
        {pendientes.length > 0 && (
          <button type="button" disabled={guardando} onClick={() => marcarMes(pendientes)} className="btn-primary px-3 py-1.5 text-[12px]">
            Ya invertí {pendientes.length > 1 ? "todo" : ""}
          </button>
        )}
      </div>

      <div className={CARD}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <div className="text-[11px] text-ink-faint">Invertido</div>
            <div className="num text-[22px] font-bold">{usd(totalInvertido)}</div>
          </div>
          <div>
            <div className="text-[11px] text-ink-faint">Vale hoy</div>
            <div className="num text-[22px] font-bold">{totalValor === null ? "—" : usd(totalValor)}</div>
          </div>
          <div>
            <div className="text-[11px] text-ink-faint">Rentabilidad</div>
            <div className={`num text-[22px] font-bold ${ganancia === null ? "" : color(ganancia)}`}>
              {ganancia === null || totalInvertido <= 0 ? "—" : pct(ganancia, totalInvertido)}
              {ganancia !== null && totalInvertido > 0 && <span className="ml-2 text-[13px]">{usd(ganancia)}</span>}
            </div>
          </div>
        </div>
        <button type="button" onClick={traerPrecios} className="mt-3 inline-flex items-center gap-1 text-[12px] text-ink-faint hover:text-accent">
          <RefreshCw size={12} /> Precios de Binance y Yahoo Finance{actualizado && ` · ${actualizado}`}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {filas.map((f) => {
          const g = f.valor === null ? null : f.valor - f.invertido;
          return (
            <div key={f.activo} className={CARD}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-semibold">{f.nombre}</h3>
                <span className="text-[11px] text-ink-faint">US${f.mensual} por mes</span>
              </div>
              <div className="num mt-0.5 text-[12px] text-ink-faint">{f.precio === null ? "Sin precio por ahora" : `${f.simbolo} ${usd(f.precio)}`}</div>
              <div className="num mt-3 text-[20px] font-bold">{f.valor === null ? "—" : usd(f.valor)}</div>
              <div className="text-[12px] text-ink-soft">
                Invertido {usd(f.invertido)}
                {g !== null && f.invertido > 0 && (
                  <b className={`num ml-2 ${color(g)}`}>
                    {pct(g, f.invertido)} ({usd(g)})
                  </b>
                )}
              </div>

              {editando === f.activo ? (
                <form
                  className="mt-3 flex flex-col gap-2 border-t border-line pt-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    guardarTotales(f);
                  }}
                >
                  <label className="text-[12px] text-ink-soft">
                    Cuánto pusiste en total (US$)
                    <input value={form.invertido} onChange={(e) => setForm({ ...form, invertido: e.target.value })} inputMode="decimal" className="input mt-1 w-full" />
                  </label>
                  <label className="text-[12px] text-ink-soft">
                    Cuánto vale hoy en tu plataforma (US$)
                    <input value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} inputMode="decimal" className="input mt-1 w-full" />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" disabled={guardando} className="btn-primary px-3 py-1.5 text-[12px]">
                      Guardar
                    </button>
                    <button type="button" onClick={() => setEditando(null)} className="btn-ghost px-3 py-1.5 text-[12px]">
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  {f.hecho ? (
                    <>
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-success">
                        <Check size={14} /> Este mes, listo
                      </span>
                      <button type="button" onClick={() => deshacer(f.activo)} className="text-[12px] text-ink-faint hover:text-danger">
                        Deshacer
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={guardando} onClick={() => marcarMes([f])} className="btn-ghost px-3 py-1.5 text-[12px]">
                      Ya invertí US${f.mensual}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const texto = (n: number) => (n ? (Math.round(n * 100) / 100).toString().replace(".", ",") : "");
                      setForm({ invertido: texto(f.invertido), valor: texto(f.valor ?? 0) });
                      setEditando(f.activo);
                    }}
                    className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-accent"
                  >
                    <Pencil size={12} /> Editar
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
