import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { exnessConfigurado, leerOperaciones } from "@/lib/exness-api";

type Acum = {
  ops: number;
  lotes: number;
  lote_max: number;
  minutos: number;
  conDuracion: number;
  dias: Set<string>;
  simbolos: Record<string, number>;
  primera: string;
  ultima: string;
};

/** Baja las operaciones del último mes, las resume por cuenta (tamaño, frecuencia, duración, instrumentos) y las guarda. */
export async function analizarOperaciones(secret: string) {
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  try {
    if (!exnessConfigurado()) throw new Error("Faltan las claves de Exness en Vercel.");
    const { filas, desde, hasta } = await leerOperaciones(30);
    const porCuenta = new Map<string, Acum>();
    for (const o of filas) {
      const cuenta = String(o.client_account ?? "").trim();
      if (!cuenta) continue;
      const cierre = o.close_date.slice(0, 10);
      const a = porCuenta.get(cuenta) ?? { ops: 0, lotes: 0, lote_max: 0, minutos: 0, conDuracion: 0, dias: new Set<string>(), simbolos: {}, primera: cierre, ultima: cierre };
      const lotes = Number(o.volume_lots) || 0;
      a.ops++;
      a.lotes += lotes;
      a.lote_max = Math.max(a.lote_max, lotes);
      if (o.open_date) {
        const min = (new Date(o.close_date).getTime() - new Date(o.open_date).getTime()) / 60_000;
        if (Number.isFinite(min) && min >= 0) {
          a.minutos += min;
          a.conDuracion++;
        }
      }
      a.dias.add(cierre);
      a.simbolos[o.symbol] = (a.simbolos[o.symbol] ?? 0) + 1;
      if (cierre < a.primera) a.primera = cierre;
      if (cierre > a.ultima) a.ultima = cierre;
      porCuenta.set(cuenta, a);
    }
    const resumen = Array.from(porCuenta, ([cuenta, a]) => ({
      cuenta,
      ops: a.ops,
      lotes: Math.round(a.lotes * 1000) / 1000,
      lote_prom: Math.round((a.lotes / a.ops) * 1000) / 1000,
      lote_max: a.lote_max,
      min_prom: a.conDuracion ? Math.round((a.minutos / a.conDuracion) * 10) / 10 : null,
      dias_activos: a.dias.size,
      simbolos: Object.fromEntries(Object.entries(a.simbolos).sort((x, y) => y[1] - x[1]).slice(0, 8)),
      primera: a.primera,
      ultima: a.ultima,
    }));
    const { error } = await supabase.rpc("exness_guardar_operativa", { p_secret: secret, p_rows: resumen });
    if (error) throw new Error(error.message);
    return { operaciones: filas.length, cuentas: resumen.length, desde, hasta };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
