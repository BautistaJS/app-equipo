import { NextResponse } from "next/server";
import { exnessConfigurado, leerEstimacion } from "@/lib/exness-api";
import { leerPersonas } from "@/lib/exness-cred";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** "Falta calificar": operaciones de BTC de los clientes pendientes de quien consulta. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  // Las cuentas salen de la base, con la sesión de quien pide: nadie puede consultar clientes ajenos.
  const { data, error } = await supabase.rpc("exness_falta_calificar");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const cuentas = (data ?? []).map((f) => f.cuenta).slice(0, 300);
  const propia = (await leerPersonas(process.env.CRON_SECRET ?? "")).find((p) => p.ownerId === user.id);
  if ((!propia && !exnessConfigurado()) || cuentas.length === 0) return NextResponse.json({ error: "No hay nada para consultar." }, { status: 400 });
  try {
    return NextResponse.json(await leerEstimacion(cuentas, propia?.cred));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
