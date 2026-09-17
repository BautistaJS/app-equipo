import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Un ingreso de spread separa automáticamente un % a ahorro (segunda fila en
 * finanzas) — compartido entre Finanzas y el quick-add flotante para que la
 * regla viva en un solo lugar.
 */
export async function registrarIngresoSpread(
  supabase: SupabaseClient<Database>,
  opts: { ownerId: string; fecha: string; monto: number; moneda: "ARS" | "USD"; usdRate: number; ahorroPct: number },
) {
  const montoArs = opts.moneda === "USD" ? opts.monto * opts.usdRate : opts.monto;
  const ahorroMonto = Math.round(montoArs * (opts.ahorroPct / 100) * 100) / 100;

  await supabase.from("ingresos").insert({
    owner_id: opts.ownerId,
    tipo: "spread",
    fecha: opts.fecha,
    mes: opts.fecha.slice(0, 7),
    moneda: opts.moneda,
    monto_original: opts.monto,
    monto_ars: montoArs,
    ahorro_pct: opts.ahorroPct,
    ahorro_monto: ahorroMonto,
  });
  await supabase.from("finanzas").insert({
    owner_id: opts.ownerId,
    tipo: "ahorro",
    fecha: opts.fecha,
    categoria: "Ahorro automático",
    descripcion: `${opts.ahorroPct}% automático de ingreso spread`,
    monto: ahorroMonto,
  });
}

export async function registrarIngresoCpa(
  supabase: SupabaseClient<Database>,
  opts: { ownerId: string; mes: string; monto: number; moneda: "ARS" | "USD"; usdRate: number },
) {
  const montoArs = opts.moneda === "USD" ? opts.monto * opts.usdRate : opts.monto;
  await supabase.from("ingresos").insert({
    owner_id: opts.ownerId,
    tipo: "cpa",
    fecha: opts.mes + "-01",
    mes: opts.mes,
    moneda: opts.moneda,
    monto_original: opts.monto,
    monto_ars: montoArs,
  });
}
