import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { sendPush } from "@/lib/push-server";
import { sincronizarExness } from "@/lib/exness-sync";

export const runtime = "nodejs";

/**
 * Corre una vez por día vía Vercel Cron (ver vercel.json): avisa de clientes
 * sin calificar hace más de 45 días y de miembros sin actividad hace más de
 * 7 días, aunque nadie abra la app. No hay sesión de usuario — el llamado
 * se autentica con CRON_SECRET, que también valida del lado de Postgres
 * (ver migraciones 015 y 017).
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );

  const [
    { data: clientesViejos, error: e1 },
    { data: inactivos, error: e2 },
    { data: seguimiento, error: e3 },
    { data: resumenDiario, error: e4 },
    { data: aniversarios, error: e5 },
    { data: pulsoDiario, error: e6 },
    { data: rankingPodio, error: e7 },
  ] = await Promise.all([
    supabase.rpc("scan_clientes_viejos_cron", { p_secret: secret }),
    supabase.rpc("scan_inactivos_cron", { p_secret: secret }),
    supabase.rpc("scan_seguimiento_cliente_cron", { p_secret: secret }),
    supabase.rpc("scan_resumen_diario_cron", { p_secret: secret }),
    supabase.rpc("scan_aniversarios_cron", { p_secret: secret }),
    supabase.rpc("scan_pulso_diario_cron", { p_secret: secret }),
    supabase.rpc("scan_ranking_podio_cron", { p_secret: secret }),
  ]);
  if (e1) return NextResponse.json({ error: e1.message }, { status: 500 });
  if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
  if (e3) return NextResponse.json({ error: e3.message }, { status: 500 });
  if (e4) return NextResponse.json({ error: e4.message }, { status: 500 });
  if (e5) return NextResponse.json({ error: e5.message }, { status: 500 });
  if (e6) return NextResponse.json({ error: e6.message }, { status: 500 });
  if (e7) return NextResponse.json({ error: e7.message }, { status: 500 });

  const [enviadosViejos, enviadosInactivos, enviadosSeguimiento, enviadosResumen, enviadosAniversarios, enviadosPulso, enviadosPodio] = await Promise.all([
    sendPush(supabase, secret, clientesViejos ?? [], "/dashboard/clientes"),
    sendPush(supabase, secret, inactivos ?? []),
    sendPush(supabase, secret, seguimiento ?? [], "/dashboard/clientes"),
    sendPush(supabase, secret, resumenDiario ?? []),
    sendPush(supabase, secret, aniversarios ?? [], "/dashboard/equipo"),
    sendPush(supabase, secret, pulsoDiario ?? []),
    sendPush(supabase, secret, rankingPodio ?? []),
  ]);

  // También sincroniza Exness una vez por día, por si el reloj por hora no está activado.
  const exness = await sincronizarExness(secret);

  const resumen = {
    clientes_viejos: { avisos: clientesViejos?.length ?? 0, enviados: enviadosViejos },
    inactivos: { avisos: inactivos?.length ?? 0, enviados: enviadosInactivos },
    seguimiento: { avisos: seguimiento?.length ?? 0, enviados: enviadosSeguimiento },
    resumen_diario: { avisos: resumenDiario?.length ?? 0, enviados: enviadosResumen },
    aniversarios: { avisos: aniversarios?.length ?? 0, enviados: enviadosAniversarios },
    pulso_diario: { avisos: pulsoDiario?.length ?? 0, enviados: enviadosPulso },
    ranking_podio: { avisos: rankingPodio?.length ?? 0, enviados: enviadosPodio },
    exness,
  };
  console.log("[cron/clientes-viejos] resultado:", JSON.stringify(resumen));

  return NextResponse.json({
    ...resumen,
  });
}
