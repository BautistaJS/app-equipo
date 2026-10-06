import { NextResponse } from "next/server";
import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import type { Database, PushSubscriptionForSend } from "@/lib/database.types";

export const runtime = "nodejs";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!,
);

type Aviso = { owner_id: string; titulo: string; cuerpo: string };

type ExnessAccountRow = {
  client_account: string;
  client_account_last_trade: string | null;
  volume_lots: number | null;
  reward_usd: number | null;
};

async function getExnessToken() {
  const res = await fetch("https://my.exnessaffiliates.com/api/v2/auth/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: process.env.EXNESS_API_LOGIN, password: process.env.EXNESS_API_PASSWORD }),
  });
  if (!res.ok) throw new Error(`Exness auth ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return data.token as string;
}

async function fetchAllExnessAccounts(token: string) {
  const rows: ExnessAccountRow[] = [];
  const limit = 200;
  let offset = 0;
  for (let page = 0; page < 100; page++) {
    const res = await fetch(
      `https://my.exnessaffiliates.com/api/reports/clients/accounts/?limit=${limit}&offset=${offset}`,
      { headers: { Authorization: `JWT ${token}` } },
    );
    if (!res.ok) throw new Error(`Exness reports ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    const data: ExnessAccountRow[] = json.data ?? [];
    rows.push(...data);
    if (data.length < limit) break;
    offset += limit;
  }
  return rows;
}

/**
 * Trae de la API de partners de Exness la última operación, volumen y
 * comisión real de cada cuenta, y los guarda como referencia (no
 * reemplazan el cálculo propio) cruzando por clientes.cuenta.
 */
async function syncExness(supabase: ReturnType<typeof createClient<Database>>, secret: string) {
  if (!process.env.EXNESS_API_LOGIN || !process.env.EXNESS_API_PASSWORD) {
    return { omitido: "faltan EXNESS_API_LOGIN / EXNESS_API_PASSWORD" };
  }
  const token = await getExnessToken();
  const cuentas = await fetchAllExnessAccounts(token);
  const rows = cuentas
    .filter((a) => a.client_account)
    .map((a) => ({
      cuenta: a.client_account,
      ultima_operacion: a.client_account_last_trade,
      volumen_lotes: a.volume_lots,
      comision_usd: a.reward_usd,
    }));
  const { data: actualizados, error } = await supabase.rpc("sync_exness_clientes_cron", {
    p_secret: secret,
    p_rows: rows,
  });
  if (error) throw new Error(error.message);
  return { cuentas_exness: cuentas.length, clientes_actualizados: actualizados ?? 0 };
}

async function sendPush(
  supabase: ReturnType<typeof createClient<Database>>,
  secret: string,
  avisos: Aviso[],
  url = "/dashboard",
) {
  if (avisos.length === 0) return 0;
  const ownerIds = avisos.map((a) => a.owner_id);
  const { data: subs } = await supabase.rpc("get_push_subscriptions_for_cron", {
    p_secret: secret,
    p_owner_ids: ownerIds,
  });
  const subsByOwner = new Map<string, PushSubscriptionForSend[]>();
  for (const s of subs ?? []) {
    if (!subsByOwner.has(s.owner_id)) subsByOwner.set(s.owner_id, []);
    subsByOwner.get(s.owner_id)!.push(s);
  }

  let enviados = 0;
  await Promise.allSettled(
    avisos.flatMap((a) => {
      const subsOwner = subsByOwner.get(a.owner_id) ?? [];
      const payload = JSON.stringify({ title: a.titulo, body: a.cuerpo, url });
      return subsOwner.map((s) =>
        webpush
          .sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
          .then(() => {
            enviados++;
          }),
      );
    }),
  );
  return enviados;
}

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

  let exness: Record<string, unknown>;
  try {
    exness = await syncExness(supabase, secret);
  } catch (err) {
    exness = { error: (err as Error).message };
  }

  // Después de la sincronización, para avisar con la última operación de hoy.
  let enfriados: Record<string, unknown>;
  try {
    const { data, error } = await supabase.rpc("scan_clientes_enfriados_cron", { p_secret: secret });
    if (error) throw new Error(error.message);
    enfriados = { avisos: data?.length ?? 0, enviados: await sendPush(supabase, secret, data ?? [], "/dashboard/clientes") };
  } catch (err) {
    enfriados = { error: (err as Error).message };
  }

  const resumen = {
    clientes_viejos: { avisos: clientesViejos?.length ?? 0, enviados: enviadosViejos },
    inactivos: { avisos: inactivos?.length ?? 0, enviados: enviadosInactivos },
    seguimiento: { avisos: seguimiento?.length ?? 0, enviados: enviadosSeguimiento },
    resumen_diario: { avisos: resumenDiario?.length ?? 0, enviados: enviadosResumen },
    aniversarios: { avisos: aniversarios?.length ?? 0, enviados: enviadosAniversarios },
    pulso_diario: { avisos: pulsoDiario?.length ?? 0, enviados: enviadosPulso },
    ranking_podio: { avisos: rankingPodio?.length ?? 0, enviados: enviadosPodio },
    exness,
    clientes_enfriados: enfriados,
  };
  console.log("[cron/clientes-viejos] resultado:", JSON.stringify(resumen));

  return NextResponse.json({
    ...resumen,
  });
}
