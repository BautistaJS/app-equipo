import webpush from "web-push";
import type { createClient } from "@supabase/supabase-js";
import type { Database, PushSubscriptionForSend } from "@/lib/database.types";

type Aviso = { owner_id: string; titulo: string; cuerpo: string };

/** Manda notificaciones push desde procesos sin sesión (crons), autenticados con CRON_SECRET. */
export async function sendPush(
  supabase: ReturnType<typeof createClient<Database>>,
  secret: string,
  avisos: Aviso[],
  url = "/dashboard",
) {
  if (avisos.length === 0) return 0;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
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
