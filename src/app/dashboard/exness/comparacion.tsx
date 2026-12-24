"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { comparar, NOMBRE_ERROR, type Resumen } from "@/lib/estado-cuenta";
import { fmtDate } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const usd = (n: number) => (n < 0 ? "-" : "") + "US$" + Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

type Fila = { cuenta: string; cliente_id: string | null; nombre: string | null; desde: string | null; hasta: string | null; datos: Resumen };

/** Cómo operan las cuentas que ya revisaste: errores más repetidos, instrumentos y cada cuenta. */
export default function Comparacion({ userId, version }: { userId: string; version: number }) {
  const supabase = createClient();
  const notify = useToast();
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [falta, setFalta] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from("revisiones_cuentas").select("*").eq("owner_id", userId).order("updated_at", { ascending: false }).limit(1000);
      if (error) return setFalta(true);
      const ids = (data ?? []).map((r) => r.cliente_id).filter((x): x is string => !!x);
      const { data: cl } = ids.length ? await supabase.from("clientes").select("id, nombre").in("id", ids) : { data: [] };
      const nombres = new Map((cl ?? []).map((c) => [c.id, c.nombre]));
      setFalta(false);
      setFilas((data ?? []).map((r) => ({ ...r, datos: r.datos as Resumen, nombre: r.cliente_id ? (nombres.get(r.cliente_id) ?? null) : null })));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, version]);

  async function borrar(cuenta: string) {
    if (!window.confirm(`¿Sacar la cuenta ${cuenta} de la comparación?`)) return;
    const { error } = await supabase.from("revisiones_cuentas").delete().eq("owner_id", userId).eq("cuenta", cuenta);
    if (error) return notify("No se pudo sacar.", "error");
    setFilas((f) => (f ?? []).filter((x) => x.cuenta !== cuenta));
  }

  if (falta) return <div className={`${CARD} text-[13px] text-warn`}>Para guardar y comparar falta correr la migración 087 en la base de datos.</div>;
  if (!filas || filas.length === 0) return null;

  const c = comparar(filas.map((f) => f.datos));
  const principal = c.errores[0];

  return (
    <div className="flex flex-col gap-4">
      <div className={CARD}>
        <h3 className="text-[15px] font-semibold">Cómo están operando</h3>
        <p className="mb-3 mt-1 text-[13px]">
          {c.cuentas === 1 ? "1 cuenta revisada" : `${c.cuentas} cuentas revisadas`}: {c.enGanancia} en ganancia.
          {principal && c.cuentas > 1 && (
            <>
              {" "}
              El error más repetido es <b>{NOMBRE_ERROR[principal.clave].toLowerCase()}</b> ({principal.cuentas} de {c.cuentas}): es un buen tema para la próxima clase.
            </>
          )}
        </p>
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
          {[
            ["depositado en esos períodos", usd(c.depositado)],
            ["resultado operando", usd(c.neto)],
            [`ganadas (${c.pctEnCero}% en cero)`, `${c.pctGanadas}%`],
            ["operaciones con stop", `${c.pctConStop}%`],
          ].map(([l, v]) => (
            <div key={l} className="rounded-lg bg-surface-2 px-2 py-2">
              <div className="num text-[17px] font-bold">{v}</div>
              <div className="text-[11px] text-ink-faint">{l}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-[12px] font-semibold text-ink-soft">Errores más repetidos</div>
            {c.errores.map((e) => (
              <div key={e.clave} className="mb-1.5">
                <div className="flex items-baseline justify-between gap-2 text-[13px]">
                  <span>{NOMBRE_ERROR[e.clave]}</span>
                  <span className="num flex-none text-ink-soft">
                    {e.cuentas} de {c.cuentas}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 rounded-full bg-surface-2">
                  <div className="h-1.5 rounded-full" style={{ width: `${(e.cuentas / c.cuentas) * 100}%`, background: "var(--danger)" }} />
                </div>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1 text-[12px] font-semibold text-ink-soft">Qué operan</div>
            {c.simbolos.map((s) => (
              <div key={s.nombre} className="flex items-baseline justify-between gap-2 py-1 text-[13px]">
                <span className="capitalize">{s.nombre}</span>
                <span className="num text-ink-soft">
                  {s.ops} ops · <b className={s.neto < 0 ? "text-danger" : "text-accent"}>{usd(s.neto)}</b>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={CARD}>
        <h3 className="mb-1 text-[15px] font-semibold">Cuenta por cuenta</h3>
        {[...filas]
          .sort((a, b) => a.datos.neto - b.datos.neto)
          .map((f) => (
            <div key={f.cuenta} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
              <div className="min-w-0 flex-1">
                {f.cliente_id && f.nombre ? (
                  <Link href={`/dashboard/clientes/${f.cliente_id}`} className="text-[13px] font-semibold hover:text-accent">
                    {f.nombre}
                  </Link>
                ) : (
                  <span className="text-[13px] font-semibold">Cuenta {f.cuenta}</span>
                )}
                <div className="text-[12px] text-ink-faint">
                  {f.datos.total} ops
                  {f.desde && f.hasta ? ` · ${fmtDate(f.desde)} a ${fmtDate(f.hasta)}` : ""}
                  {f.datos.errores[0] ? ` · ${NOMBRE_ERROR[f.datos.errores[0]]}` : ""}
                </div>
              </div>
              <span className={`num flex-none text-[13px] font-bold ${f.datos.neto < 0 ? "text-danger" : "text-accent"}`}>{usd(f.datos.neto)}</span>
              <button type="button" onClick={() => borrar(f.cuenta)} className="flex-none text-ink-faint" aria-label={`Sacar la cuenta ${f.cuenta}`}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
