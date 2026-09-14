"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Cliente, Finanza } from "@/lib/database.types";
import { currentMonthKey, fmtMoney, monthKey, monthLabel } from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";

export default function ResumenPage() {
  const supabase = createClient();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ data: c }, { data: f }] = await Promise.all([
        supabase.from("clientes").select("*"),
        supabase.from("finanzas").select("*"),
      ]);
      setClientes(c ?? []);
      setFinanzas(f ?? []);
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mk = currentMonthKey();
  const gastoMes = finanzas
    .filter((f) => f.tipo === "gasto" && monthKey(f.fecha) === mk)
    .reduce((s, f) => s + Number(f.monto || 0), 0);
  const ahorroTotal = finanzas
    .filter((f) => f.tipo === "ahorro")
    .reduce((s, f) => s + Number(f.monto || 0), 0);
  const fondeosNuevosMes = clientes.filter((c) => monthKey(c.fecha) === mk).length;
  const sinCalificar = clientes.filter((c) => !c.calificado).length;
  const comisionMes = clientes
    .filter((c) => c.calificado && c.mes_calificacion === mk)
    .reduce((s, c) => s + Number(c.comision || 0), 0);

  return (
    <section>
      <div className="mb-6">
        <h2 className="font-display text-[26px] font-semibold">Resumen</h2>
        <div className="mt-1 text-[13px] text-ink-soft">
          {new Date().toLocaleDateString("es-AR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-ink-faint">Cargando…</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3">
          <KpiTile label="Gasto del mes" value={"$" + fmtMoney(gastoMes)} />
          <KpiTile label="Ahorro acumulado" value={"$" + fmtMoney(ahorroTotal)} />
          <KpiTile label="Fondeos nuevos (mes)" value={fondeosNuevosMes} />
          <KpiTile
            label="Sin calificar (total)"
            value={sinCalificar}
            delta="Todos los meses — hasta que cobrás la comisión"
          />
          <KpiTile
            label="Comisión del mes"
            value={"US$" + fmtMoney(comisionMes)}
            delta={`Calificados en ${monthLabel(mk)}`}
          />
        </div>
      )}
    </section>
  );
}
