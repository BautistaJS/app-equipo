"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { ExnessRankingFila } from "@/lib/database.types";
import { currentMonthKey, monthLabel, todayLocalISO } from "@/lib/utils";
import EmptyState from "@/components/empty-state";

const CARD =
  "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const usd = (n: number) =>
  "US$ " +
  n.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const MEDALLAS = ["🥇", "🥈", "🥉"];

const DIAS_SIN_OPERAR = 4;

function diasSinOperar(iso: string | null) {
  if (!iso) return null;
  return Math.round(
    (new Date(todayLocalISO() + "T00:00:00").getTime() -
      new Date(iso + "T00:00:00").getTime()) /
      86_400_000,
  );
}

function mesAnterior(mk: string) {
  const [y, m] = mk.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Los clientes que más spread te dieron en el mes. El spread lo paga Exness todos los días y viene de su API. */
export default function Ranking() {
  const supabase = createClient();
  const actual = currentMonthKey();
  const [mes, setMes] = useState(actual);
  const [filas, setFilas] = useState<ExnessRankingFila[] | null>(null);
  const [todos, setTodos] = useState(false);

  useEffect(() => {
    let vigente = true;
    setFilas(null);
    supabase.rpc("exness_ranking_spread", { p_mes: mes }).then(({ data }) => {
      if (vigente) setFilas(data ?? []);
    });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes]);

  const meses = [actual, mesAnterior(actual)];
  const total = (filas ?? []).reduce((a, f) => a + Number(f.reward_usd), 0);
  const max = Number(filas?.[0]?.reward_usd ?? 1);
  const lista = todos ? (filas ?? []) : (filas ?? []).slice(0, 20);

  return (
    <div className={CARD}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Quién más spread te dio</h3>
        <select
          value={mes}
          onChange={(e) => setMes(e.target.value)}
          className="input w-auto"
          aria-label="Mes del ranking"
        >
          {meses.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </div>
      {filas === null ? (
        <p className="text-[13px] text-ink-faint">Cargando…</p>
      ) : filas.length === 0 ? (
        <EmptyState
          variant="chart"
          title="Todavía no hay spread de este mes"
          subtitle="Se carga con la sincronización de Exness (cada hora). Si recién activaste esto, probá “Sincronizar ahora”."
        />
      ) : (
        <>
          <div className="flex flex-col gap-2.5">
            {lista.map((f, i) => {
              const dias = diasSinOperar(f.ultima_operacion);
              const parado = dias !== null && dias >= DIAS_SIN_OPERAR;
              return (
                <div key={f.client_uid}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
                    <span className="min-w-0 truncate">
                      <span className="mr-1.5 inline-block w-6 text-center text-[12px] text-ink-faint">
                        {MEDALLAS[i] ?? i + 1}
                      </span>
                      {f.cliente_id ? (
                        <Link
                          href={`/dashboard/clientes/${f.cliente_id}`}
                          className="font-semibold hover:text-accent"
                        >
                          {f.nombre}
                        </Link>
                      ) : (
                        <span className="font-semibold">
                          {f.nombre ??
                            `Sin cargar · ID ${f.client_uid.replace(/^cta:/, "")}`}
                        </span>
                      )}
                    </span>
                    <span className="num flex-none text-ink-soft">
                      {usd(Number(f.reward_usd))}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2">
                    <div
                      className="h-2 rounded-full"
                      style={{
                        width: `${Math.max(3, (Number(f.reward_usd) / max) * 100)}%`,
                        background: parado ? "var(--warn)" : "var(--accent)",
                      }}
                    />
                  </div>
                  {parado && (
                    <p className="mt-1 text-[12px] font-semibold text-warn">
                      💤 No opera hace {dias} días
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {filas.length > 20 && (
            <button
              type="button"
              onClick={() => setTodos(!todos)}
              className="btn-ghost mt-3 text-[12px]"
            >
              {todos ? "Ver solo los 20 primeros" : `Ver los ${filas.length}`}
            </button>
          )}
          <p className="mt-3 text-[12px] text-ink-faint">
            {filas.length} clientes te dieron {usd(total)} en {monthLabel(mes)}.
            Es lo que paga Exness, al día de la última sincronización. En
            naranja, los que llevan {DIAS_SIN_OPERAR} días o más sin operar.
          </p>
        </>
      )}
    </div>
  );
}
