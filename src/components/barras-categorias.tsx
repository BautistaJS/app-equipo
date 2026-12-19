"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIAS_GASTO, fmtMoney, iconoCategoria } from "@/lib/utils";
import { AVISO_TOPE, claveCategoria } from "@/lib/topes";
import { useToast } from "@/components/toast-provider";
import EmptyState, { enfocarForm } from "@/components/empty-state";

type Fila = { categoria: string; monto: number };
type Tope = { categoria: string; monto: number };

/** Gasto por categoría, con tope mensual opcional. Con "Todos los meses" el tope no aplica. */
export default function BarrasCategorias({ filas, mes, userId }: { filas: Fila[]; mes: string; userId: string | null }) {
  const supabase = createClient();
  const notify = useToast();
  const [topes, setTopes] = useState<Tope[]>([]);
  const [falta, setFalta] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [monto, setMonto] = useState("");
  const [otra, setOtra] = useState("");
  const porMes = mes !== "todos";

  async function load() {
    if (!userId) return;
    const { data, error } = await supabase.from("presupuestos").select("categoria, monto").eq("owner_id", userId);
    setFalta(!!error && /presupuestos/.test(error.message));
    setTopes(data ?? []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const topeDe = (categoria: string) => topes.find((t) => claveCategoria(t.categoria) === claveCategoria(categoria));

  // Las categorías con tope se muestran aunque este mes no tengan gastos.
  const todas = porMes
    ? [
        ...filas,
        ...topes
          .filter((t) => !filas.some((f) => claveCategoria(f.categoria) === claveCategoria(t.categoria)))
          .map((t) => ({ categoria: t.categoria, monto: 0 })),
      ]
    : filas;
  const max = Math.max(1, ...filas.map((f) => f.monto));
  const sinTope = CATEGORIAS_GASTO.filter((c) => !todas.some((f) => claveCategoria(f.categoria) === claveCategoria(c)));

  function editar(categoria: string) {
    setEditando(categoria);
    setMonto(String(topeDe(categoria)?.monto ?? ""));
  }

  // Vacío o 0 quita el tope.
  async function guardar(e: React.FormEvent, categoria: string) {
    e.preventDefault();
    if (!userId) return;
    const nombre = topeDe(categoria)?.categoria ?? categoria;
    const { error } =
      Number(monto) > 0
        ? await supabase.from("presupuestos").upsert({ owner_id: userId, categoria: nombre, monto: Number(monto) })
        : await supabase.from("presupuestos").delete().eq("owner_id", userId).eq("categoria", nombre);
    if (error) {
      notify("No pudimos guardar el tope.", "error");
      return;
    }
    notify(Number(monto) > 0 ? `Tope de ${nombre} guardado` : `Tope de ${nombre} quitado`);
    setEditando(null);
    setOtra("");
    load();
  }

  const formulario = (categoria: string) => (
    <form onSubmit={(e) => guardar(e, categoria)} className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <input
        type="number"
        min="0"
        inputMode="numeric"
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
        placeholder="Tope por mes ($)"
        aria-label={`Tope mensual de ${categoria}`}
        className="input w-40"
        autoFocus
      />
      <button type="submit" className="btn-primary px-3 py-1.5 text-[12px]">
        Guardar
      </button>
      <button type="button" onClick={() => setEditando(null)} className="btn-ghost text-[12px]">
        Cancelar
      </button>
    </form>
  );

  return (
    <>
      {porMes && falta && <p className="mb-3 text-[12px] text-warn">Para usar topes falta correr la migración 072.</p>}
      {todas.length === 0 ? (
        <EmptyState
          variant="wallet"
          title={porMes ? "No hay gastos en este mes" : "Todavía no cargaste gastos"}
          accion={{ label: "Cargar un gasto", onClick: () => enfocarForm("form-movimiento") }}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {todas.map((c) => {
            const tope = porMes ? topeDe(c.categoria) : undefined;
            const uso = tope ? c.monto / Number(tope.monto) : 0;
            const color = !tope || uso > 1 ? "var(--danger)" : uso >= AVISO_TOPE ? "var(--warn)" : "var(--success)";
            const ancho = tope ? Math.min(100, uso * 100) : (c.monto / max) * 100;
            return (
              <div key={c.categoria}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                  <span className="min-w-0 truncate font-semibold">{c.categoria}</span>
                  <span className="flex flex-none items-center gap-2">
                    <span className="num text-ink-soft">
                      ${fmtMoney(c.monto)}
                      {tope && ` de $${fmtMoney(Number(tope.monto))}`}
                    </span>
                    {porMes && !falta && c.categoria !== "Sin categoría" && (
                      <button type="button" onClick={() => editar(c.categoria)} className="text-[12px] font-semibold text-accent">
                        {tope ? "Editar" : "+ Tope"}
                      </button>
                    )}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-2">
                  <div className="h-2 rounded-full" style={{ width: `${c.monto > 0 ? Math.max(4, ancho) : 0}%`, background: color }} />
                </div>
                {tope && uso >= AVISO_TOPE && (
                  <p className="mt-1 text-[12px] font-semibold" style={{ color }}>
                    {uso > 1
                      ? `Te pasaste por $${fmtMoney(c.monto - Number(tope.monto))}`
                      : `Vas en ${Math.round(uso * 100)}%: te quedan $${fmtMoney(Number(tope.monto) - c.monto)}`}
                  </p>
                )}
                {editando === c.categoria && formulario(c.categoria)}
              </div>
            );
          })}
        </div>
      )}
      {porMes && !falta && sinTope.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <select
            value={otra}
            onChange={(e) => {
              setOtra(e.target.value);
              if (e.target.value) editar(e.target.value);
            }}
            className="input w-full sm:w-auto"
            aria-label="Poner tope a otra categoría"
          >
            <option value="">Poner tope a otra categoría…</option>
            {sinTope.map((c) => (
              <option key={c} value={c}>
                {iconoCategoria(c)} {c}
              </option>
            ))}
          </select>
          {otra && editando === otra && formulario(otra)}
        </div>
      )}
    </>
  );
}
