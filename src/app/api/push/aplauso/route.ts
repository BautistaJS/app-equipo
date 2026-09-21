import { NextResponse } from "next/server";
import webpush from "web-push";
import { createClient } from "@/lib/supabase/server";
import type { PushSubscriptionForSend } from "@/lib/database.types";

export const runtime = "nodejs";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!,
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const destino = typeof body?.destino === "string" ? body.destino : "";
  const emoji = body?.emoji;
  const contexto = typeof body?.contexto === "string" ? body.contexto.slice(0, 200) : "";
  if (!UUID.test(destino) || (emoji !== "👏" && emoji !== "🔥")) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { data: nombre, error } = await supabase.rpc("aplaudir", {
    p_destino: destino,
    p_emoji: emoji,
    p_contexto: contexto,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!nombre) return NextResponse.json({ enviado: false });

  const { data } = await supabase.rpc("get_push_subscriptions_de", { p_destino: destino });
  const subs: PushSubscriptionForSend[] = data ?? [];
  const payload = JSON.stringify({ title: `${emoji} ${nombre} te aplaudió`, body: contexto, url: "/dashboard/equipo" });
  await Promise.allSettled(
    subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)),
  );
  return NextResponse.json({ enviado: true, push: subs.length });
}
