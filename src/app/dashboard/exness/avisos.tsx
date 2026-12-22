"use client";

import { useState } from "react";
import Link from "next/link";
import type { ExnessEvento } from "@/lib/database.types";
import { fmtDateTime } from "@/lib/utils";
import EmptyState from "@/components/empty-state";

export const TIPOS: Record<string, { label: string; emoji: string }> = {
  riesgo_falsa: { label: "Riesgo de cuenta falsa", emoji: "🚨" },
  deposito_fallido: { label: "Depósito fallido", emoji: "💳" },
  primer_deposito: { label: "Primer depósito", emoji: "💰" },
  primera_operacion: { label: "Primera operación", emoji: "🚀" },
  volvio_a_operar: { label: "Volvió a operar", emoji: "🔁" },
  recarga: { label: "Recarga", emoji: "➕" },
  baja_saldo: { label: "Bajó el saldo", emoji: "📉" },
  inactividad: { label: "Dejó de operar", emoji: "💤" },
  cuenta_nueva: { label: "Cuenta nueva", emoji: "🆕" },
  sin_standard_plus: { label: "Sin Standard Plus", emoji: "⚠️" },
};

const POR_PAGINA = 40;

export default function Avisos({ eventos }: { eventos: ExnessEvento[] }) {
  const [filtro, setFiltro] = useState("todos");
  const [cantidad, setCantidad] = useState(POR_PAGINA);

  // Solo los tipos que hay: menos botones sueltos.
  const conteo = new Map<string, number>();
  for (const e of eventos) conteo.set(e.tipo, (conteo.get(e.tipo) ?? 0) + 1);
  const visibles = filtro === "todos" ? eventos : eventos.filter((e) => e.tipo === filtro);

  return (
    <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[["todos", `Todos · ${eventos.length}`], ...Array.from(conteo, ([k, n]) => [k, `${TIPOS[k]?.emoji ?? "🔔"} ${TIPOS[k]?.label ?? k} · ${n}`])].map(
          ([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFiltro(id);
                setCantidad(POR_PAGINA);
              }}
              className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${
                filtro === id ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft"
              }`}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {visibles.length === 0 ? (
        <EmptyState
          variant="inbox"
          title="Todavía no hay avisos"
          subtitle="Cuando un cliente deposite, opere, recargue o deje de operar, aparece acá y te llega la notificación."
        />
      ) : (
        <div className="flex flex-col">
          {visibles.slice(0, cantidad).map((e) => (
            <Link
              key={e.id}
              href={e.cliente_id ? `/dashboard/clientes/${e.cliente_id}` : "/dashboard/clientes"}
              className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0 hover:bg-surface-2"
            >
              <span className="flex-none text-[18px]" aria-hidden="true">
                {TIPOS[e.tipo]?.emoji ?? "🔔"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{e.detalle}</span>
                <span className="block text-[12px] text-ink-faint">
                  {e.cuenta ? `Cuenta ${e.cuenta} · ` : ""}
                  {fmtDateTime(e.created_at)}
                </span>
              </span>
            </Link>
          ))}
          {visibles.length > cantidad && (
            <button type="button" onClick={() => setCantidad(cantidad + POR_PAGINA)} className="btn-ghost mt-2 self-center text-[12px]">
              Ver más ({visibles.length - cantidad})
            </button>
          )}
        </div>
      )}
    </div>
  );
}
