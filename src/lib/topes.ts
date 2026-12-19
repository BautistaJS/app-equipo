import type { createClient } from "@/lib/supabase/client";
import { fmtMoney, todayLocalISO } from "@/lib/utils";

export const AVISO_TOPE = 0.8;

export const claveCategoria = (c: string | null | undefined) => (c ?? "").trim().toLowerCase();

/** Después de cargar un gasto: mensaje de aviso si la categoría llegó al 80% de su tope en ese mes. */
export async function avisoTope(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  categoria: string | null,
  fecha: string | null,
): Promise<string | null> {
  const clave = claveCategoria(categoria);
  if (!clave) return null;
  const { data: topes } = await supabase.from("presupuestos").select("categoria, monto").eq("owner_id", userId);
  const tope = (topes ?? []).find((t) => claveCategoria(t.categoria) === clave);
  if (!tope) return null;

  const mes = (fecha || todayLocalISO()).slice(0, 7);
  const [y, m] = mes.split("-").map(Number);
  const siguiente = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const { data: gastos } = await supabase
    .from("finanzas")
    .select("categoria, monto")
    .eq("owner_id", userId)
    .eq("tipo", "gasto")
    .gte("fecha", `${mes}-01`)
    .lt("fecha", `${siguiente}-01`);
  const total = (gastos ?? [])
    .filter((g) => claveCategoria(g.categoria) === clave)
    .reduce((a, g) => a + Number(g.monto || 0), 0);
  const uso = total / Number(tope.monto);
  if (uso < AVISO_TOPE) return null;
  const cifras = `$${fmtMoney(total)} de $${fmtMoney(Number(tope.monto))}`;
  return uso > 1
    ? `Te pasaste del tope de ${tope.categoria}: ${cifras}`
    : `Vas en ${Math.round(uso * 100)}% del tope de ${tope.categoria}: ${cifras}`;
}
