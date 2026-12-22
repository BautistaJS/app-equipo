"use client";

import Link from "next/link";
import type { ExnessCuentaCliente } from "@/lib/database.types";
import { fmtDate } from "@/lib/utils";
import EmptyState from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
// Exness no da montos exactos, solo en qué rango está cada uno.
const RANGOS = ["—", "US$ 0–10", "US$ 10–50", "US$ 50–250", "US$ 250–1.000", "US$ 1.000–5.000", "más de US$ 5.000"];

export default function Vinculados({ cuentas }: { cuentas: ExnessCuentaCliente[] }) {
  const porCliente = new Map<string, ExnessCuentaCliente[]>();
  for (const c of cuentas) porCliente.set(c.cliente_id, [...(porCliente.get(c.cliente_id) ?? []), c]);
  return (
    <div className={CARD}>
      <p className="mb-3 text-[12px] text-ink-faint">
        Se vinculan solos por el número de cuenta que cargaste en Clientes. Si abren otra cuenta, aparece debajo de su nombre.
      </p>
      {porCliente.size === 0 ? (
        <EmptyState variant="people" title="Ningún cliente vinculado todavía" subtitle="Cargá el número de cuenta de Exness en cada cliente.">
          <Link href="/dashboard/clientes" className="btn-primary mt-2">
            Ir a Clientes
          </Link>
        </EmptyState>
      ) : (
        <div className="max-h-[70vh] overflow-y-auto">
          {Array.from(porCliente.values()).map((lista) => (
            <details key={lista[0].cliente_id} className="border-t border-line first-of-type:border-t-0">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 py-2.5 text-[13px]">
                <span className="min-w-0 flex-1 truncate font-semibold">{lista[0].nombre}</span>
                {lista[0].ftd && <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">Depositó</span>}
                {lista[0].ftt && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Opera</span>}
                <span className="text-[12px] text-ink-faint">
                  {lista.length} cuenta{lista.length === 1 ? "" : "s"}
                </span>
              </summary>
              <div className="pb-2.5 pl-3">
                <p className="mb-1 text-[12px] text-ink-soft">
                  Depósitos: {RANGOS[lista[0].rango_deposito ?? 0]} · Saldo: {RANGOS[lista[0].rango_saldo ?? 0]}
                </p>
                {lista.map((c) => (
                  <div key={c.cuenta} className="flex flex-wrap items-center gap-x-3 py-1 text-[12px]">
                    <span className="num font-semibold">{c.cuenta}</span>
                    <span className="text-ink-faint">
                      {[c.tipo_cuenta, c.plataforma].filter(Boolean).join(" · ")}
                      {c.cuenta === c.cuenta_cargada ? " · la que cargaste" : ""}
                    </span>
                    <span className="ml-auto text-ink-soft">Últ. op.: {c.ultima_operacion ? fmtDate(c.ultima_operacion) : "—"}</span>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
