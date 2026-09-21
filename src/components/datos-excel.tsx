"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Cliente, Finanza, Ingreso } from "@/lib/database.types";
import ExportTodo from "@/app/dashboard/export-todo";
import ImportTodo from "@/app/dashboard/import-todo";

/** Exportar todo a Excel e importar desde Excel (clientes, finanzas e ingresos). */
export default function DatosExcel({ userId }: { userId: string }) {
  const supabase = createClient();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [ingresos, setIngresos] = useState<Ingreso[]>([]);

  const cargar = useCallback(async () => {
    const [c, f, i] = await Promise.all([
      supabase.from("clientes").select("*").eq("owner_id", userId),
      supabase.from("finanzas").select("*").eq("owner_id", userId),
      supabase.from("ingresos").select("*").eq("owner_id", userId),
    ]);
    setClientes(c.data ?? []);
    setFinanzas(f.data ?? []);
    setIngresos(i.data ?? []);
  }, [supabase, userId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="mt-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <h3 className="mb-1 text-[15px] font-semibold">Tus datos en Excel</h3>
      <p className="mb-3.5 text-[13px] text-ink-soft">
        Bajá una copia de todo (clientes, finanzas e ingresos) o cargá de una vez lo que tengas en una planilla.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <ExportTodo clientes={clientes} finanzas={finanzas} ingresos={ingresos} />
        <ImportTodo userId={userId} onDone={cargar} />
      </div>
    </div>
  );
}
