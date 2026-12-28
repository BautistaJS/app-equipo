import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { exnessConfigurado, leerExness, leerRecompensas } from "@/lib/exness-api";
import { sendPush } from "@/lib/push-server";

/** Lee los reportes de Exness, los compara en la base (RPC) y manda los avisos. */
export async function sincronizarExness(secret: string) {
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  try {
    if (!exnessConfigurado()) {
      throw new Error("Faltan EXNESS_API_KEY, EXNESS_API_SECRET o EXNESS_API_HOST en Vercel.");
    }
    const { cuentas, clientes } = await leerExness();
    const { data, error } = await supabase.rpc("exness_sincronizar", { p_secret: secret, p_cuentas: cuentas, p_clientes: clientes });
    if (error) throw new Error(error.message);
    const enviados = await sendPush(supabase, secret, data ?? [], "/dashboard/exness");
    // Lo que ganó cada cliente (acumulado): sirve para medir cuánto le falta a cada cuenta para calificar.
    try {
      const acumulado = clientes.filter((c) => c.uid).map((c) => ({ uid: c.uid, reward: c.reward }));
      const { error: errAcum } = await supabase.rpc("exness_guardar_acumulado", { p_secret: secret, p_rows: acumulado });
      if (errAcum) throw new Error(errAcum.message);
      // Con el beneficio al día, avisa quién llegó a la meta. Si falta la migración 089 no frena nada.
      const { data: califican, error: errCal } = await supabase.rpc("exness_avisar_calificados", { p_secret: secret });
      if (errCal) console.error("Calificados:", errCal.message);
      else await sendPush(supabase, secret, califican ?? [], "/dashboard/exness");
    } catch (e) {
      await supabase.rpc("exness_registrar_error", { p_secret: secret, p_error: `Acumulado de spread: ${(e as Error).message}` });
    }
    // El spread va aparte: si falla no se pierden los avisos, pero queda a la vista del administrador.
    try {
      const recompensas = await leerRecompensas();
      const { error: errRec } = await supabase.rpc("exness_guardar_rewards", { p_secret: secret, p_rows: recompensas });
      if (errRec) throw new Error(errRec.message);
    } catch (e) {
      await supabase.rpc("exness_registrar_error", { p_secret: secret, p_error: `Ranking de spread: ${(e as Error).message}` });
    }
    // Foto del mes para los reportes. Si falta la migración 086 no frena nada.
    const { error: errFoto } = await supabase.rpc("reporte_guardar_foto", { p_secret: secret });
    if (errFoto) console.error("Foto mensual:", errFoto.message);
    return { cuentas: cuentas.length, clientes: clientes.length, avisos: data?.length ?? 0, enviados };
  } catch (err) {
    const mensaje = (err as Error).message;
    await supabase.rpc("exness_registrar_error", { p_secret: secret, p_error: mensaje });
    return { error: mensaje };
  }
}
