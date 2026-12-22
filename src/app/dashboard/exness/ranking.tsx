"use client";

import { useState } from "react";
import type { RevolutionCuenta } from "@/lib/revolution";
import { ORIGEN_PROPIO } from "@/lib/revolution";
import { fmtDate } from "@/lib/utils";
import EmptyState from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const usd = (n: number) => "US$ " + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MEDALLAS = ["🥇", "🥈", "🥉"];

/** Los clientes que más spread dieron en el mes, según el último corte de Revolution. */
export default function Ranking({ cuentas, nombres, onImportar }: { cuentas: RevolutionCuenta[]; nombres: Map<string, string>; onImportar: () => void }) {
  const [todos, setTodos] = useState(false);
  const propias = cuentas.filter((c) => c.origen === ORIGEN_PROPIO && c.spread_mes > 0).sort((a, b) => b.spread_mes - a.spread_mes);
  if (cuentas.length === 0) {
    return (
      <div className={CARD}>
        <EmptyState variant="chart" title="Todavía no hay datos de spread" subtitle="El ranking sale del corte de Revolution. Importalo en la pestaña Revolution.">
          <button type="button" onClick={onImportar} className="btn-primary mt-2">
            Ir a Revolution
          </button>
        </EmptyState>
      </div>
    );
  }
  const total = propias.reduce((a, c) => a + c.spread_mes, 0);
  const max = propias[0]?.spread_mes ?? 1;
  const lista = todos ? propias : propias.slice(0, 20);
  return (
    <div className={CARD}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Quién más spread dio este mes</h3>
        <span className="text-[12px] text-ink-faint">Corte del {cuentas[0]?.corte ? fmtDate(cuentas[0].corte) : "—"}</span>
      </div>
      <div className="flex flex-col gap-2.5">
        {lista.map((c, i) => {
          const nombre = nombres.get(c.cuenta) ?? (c.cuenta_trading ? nombres.get(c.cuenta_trading) : undefined);
          return (
            <div key={c.cuenta}>
              <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                <span className="min-w-0 truncate">
                  <span className="mr-1.5 inline-block w-6 text-center text-[12px] text-ink-faint">{MEDALLAS[i] ?? i + 1}</span>
                  <span className="font-semibold">{nombre ?? `Cuenta ${c.cuenta}`}</span>
                  {nombre && <span className="ml-1.5 text-[12px] text-ink-faint">{c.cuenta}</span>}
                </span>
                <span className="num flex-none text-ink-soft">
                  {usd(c.spread_mes)} <span className="text-[11px] text-ink-faint">· tuyo {usd(c.spread_20)}</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-2">
                <div className="h-2 rounded-full" style={{ width: `${Math.max(3, (c.spread_mes / max) * 100)}%`, background: "var(--accent)" }} />
              </div>
            </div>
          );
        })}
      </div>
      {propias.length > 20 && (
        <button type="button" onClick={() => setTodos(!todos)} className="btn-ghost mt-3 text-[12px]">
          {todos ? "Ver solo los 20 primeros" : `Ver las ${propias.length} cuentas`}
        </button>
      )}
      <p className="mt-3 text-[12px] text-ink-faint">
        {propias.length} cuentas generaron {usd(total)} este mes. Solo cuentas tuyas; los nombres salen de tus clientes cargados.
      </p>
    </div>
  );
}
