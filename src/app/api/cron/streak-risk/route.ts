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

/**
 * Corre una vez por día a las 22hs ART (ver vercel.json) y avisa, solo a
 * quienes activaron el opt-in en Perfil, si todavía no cargaron actividad
 * hoy — para no perder la racha. Igual que clientes-viejos: se autentica
 * con CRON_SECRET, validado también del lado de Postgres (migración 025).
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

  const { data: avisos, error } = await supabase.rpc("scan_streak_risk_cron", { p_secret: secret });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let enviados = 0;
  if (avisos && avisos.length > 0) {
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

    await Promise.allSettled(
      avisos.flatMap((a) => {
        const subsOwner = subsByOwner.get(a.owner_id) ?? [];
        const payload = JSON.stringify({ title: a.titulo, body: a.cuerpo, url: "/dashboard/perfil" });
        return subsOwner.map((s) =>
          webpush
            .sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
            .then(() => {
              enviados++;
            }),
        );
      }),
    );
  }

  return NextResponse.json({ avisos: avisos?.length ?? 0, enviados });
}
