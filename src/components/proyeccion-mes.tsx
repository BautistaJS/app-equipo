"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ORIGEN_PROPIO } from "@/lib/revolution";
import { currentMonthKey, monthLabel } from "@/lib/utils";

const usd = (n: number) => "US$ " + n.toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Días hábiles (lunes a viernes) del mes entre dos días, ambos inclusive. El forex no opera los fines de semana. */
function habiles(anio: number, mes0: number, desde: number, hasta: number) {
  let n = 0;
  for (let d = desde; d <= hasta; d++) {
    const dow = new Date(anio, mes0, d).getDay();
    if (dow !== 0 && dow !== 6) n++;
  }
  return n;
}

/** Cuánto vas a cobrar este mes: el spread que ya pagó Exness, a qué ritmo viene y el CPA que Revolution ya calculó. */
export default function ProyeccionMes() {
  const supabase = createClient();
  const [datos, setDatos] = useState<{ spread: number; clientes: number; cpa: number } | null>(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: sp }, { data: rv }] = await Promise.all([
        supabase.rpc("exness_spread_mes", { p_mes: currentMonthKey() }),
        supabase.from("revolution_cuentas").select("comision_mes, origen").eq("owner_id", user.id).limit(5000),
      ]);
      const spread = Number(sp?.[0]?.total ?? 0);
      if (spread <= 0) return;
      const cpa = (rv ?? []).filter((c) => c.origen === ORIGEN_PROPIO).reduce((a, c) => a + Number(c.comision_mes ?? 0), 0);
      setDatos({ spread, clientes: sp?.[0]?.clientes ?? 0, cpa });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!datos) return null;
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes0 = hoy.getMonth();
  const diasMes = new Date(anio, mes0 + 1, 0).getDate();
  // Exness paga hasta ayer: el ritmo se mide en días hábiles ya cerrados.
  const transcurridos = habiles(anio, mes0, 1, hoy.getDate() - 1);
  const totales = habiles(anio, mes0, 1, diasMes);
  const ritmo = transcurridos > 0 ? datos.spread / transcurridos : 0;
  const proyeccionSpread = transcurridos > 0 ? ritmo * totales : datos.spread;
  const total = proyeccionSpread + datos.cpa;
  const avance = proyeccionSpread > 0 ? Math.min(100, (datos.spread / proyeccionSpread) * 100) : 0;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Tu mes · {monthLabel(currentMonthKey())}</h3>
        <Link href="/dashboard/exness" className="text-[12px] font-semibold text-accent">
          Ver ranking
        </Link>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className="num text-[26px] font-bold text-accent">{usd(total)}</span>
        <span className="text-[12px] text-ink-faint">proyectado a fin de mes</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-surface-2">
        <div className="h-2 rounded-full" style={{ width: `${Math.max(3, avance)}%`, background: "var(--accent)" }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
        <div>
          <dt className="text-ink-faint">Spread cobrado</dt>
          <dd className="num text-[14px] font-semibold">{usd(datos.spread)}</dd>
        </div>
        <div>
          <dt className="text-ink-faint">Ritmo por día hábil</dt>
          <dd className="num text-[14px] font-semibold">{usd(ritmo)}</dd>
        </div>
        <div>
          <dt className="text-ink-faint">CPA calculado</dt>
          <dd className="num text-[14px] font-semibold">{usd(datos.cpa)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-[11px] text-ink-faint">
        Spread: lo que paga Exness, de {datos.clientes} clientes, proyectado según su ritmo en días hábiles. CPA: solo lo que Revolution ya calculó, sin estimar cuentas pendientes.
      </p>
    </div>
  );
}
