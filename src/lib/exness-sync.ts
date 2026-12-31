import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { exnessConfigurado, leerExness, leerRecompensas } from "@/lib/exness-api";
import { leerPersonas, supabaseServidor, type Persona } from "@/lib/exness-cred";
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
    // Quien tiene clave propia recibe sus avisos desde ella, no desde la general.
    const propios = new Set((await leerPersonas(secret)).map((p) => p.ownerId));
    const enviados = await sendPush(supabase, secret, (data ?? []).filter((a) => !propios.has(a.owner_id)), "/dashboard/exness");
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

/** Sincroniza a una persona con su propia clave. Un error queda anotado en su conexión y no frena a las demás. */
export async function sincronizarPersona(secret: string, { ownerId, cred }: Persona) {
  const supabase = supabaseServidor();
  try {
    const [{ cuentas, clientes }, recompensas] = await Promise.all([leerExness(cred), leerRecompensas(cred)]);
    const { data, error } = await supabase.rpc("exness_sincronizar_propio", {
      p_secret: secret,
      p_owner: ownerId,
      p_cuentas: cuentas,
      p_clientes: clientes,
      p_rewards: recompensas,
    });
    if (error) throw new Error(error.message);
    await sendPush(supabase, secret, data ?? [], "/dashboard/exness");
    const { data: califican } = await supabase.rpc("exness_avisar_calificados", { p_secret: secret });
    await sendPush(supabase, secret, califican ?? [], "/dashboard/exness");
    return { cuentas: cuentas.length, clientes: clientes.length, avisos: data?.length ?? 0 };
  } catch (err) {
    const mensaje = (err as Error).message;
    await supabase.rpc("exness_cred_error", { p_secret: secret, p_owner: ownerId, p_error: mensaje });
    return { error: mensaje };
  }
}

/** Todas las claves personales, de a tres a la vez. */
export async function sincronizarPersonas(secret: string) {
  const personas = await leerPersonas(secret);
  for (let i = 0; i < personas.length; i += 3) {
    await Promise.all(personas.slice(i, i + 3).map((p) => sincronizarPersona(secret, p)));
  }
  return personas.length;
}
