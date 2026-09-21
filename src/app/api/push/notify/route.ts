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

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const scope = body?.scope;
  const titulo = typeof body?.titulo === "string" ? body.titulo : "";
  const cuerpo = typeof body?.cuerpo === "string" ? body.cuerpo : "";
  const targetIds: string[] = Array.isArray(body?.targetIds) ? body.targetIds.filter((v: unknown) => typeof v === "string") : [];

  if (
    (scope !== "self" && scope !== "broadcast" && scope !== "celebracion" && scope !== "privado") ||
    !titulo.trim() ||
    !cuerpo.trim() ||
    (scope === "privado" && targetIds.length === 0)
  ) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  let subs: PushSubscriptionForSend[] = [];

  if (scope === "broadcast") {
    const { error: rpcError } = await supabase.rpc("send_broadcast", { p_titulo: titulo, p_cuerpo: cuerpo });
    if (rpcError) return NextResponse.json({ error: rpcError.message }, { status: 403 });
    const { data } = await supabase.rpc("get_all_push_subscriptions");
    subs = data ?? [];
  } else if (scope === "celebracion") {
    const { error: rpcError } = await supabase.rpc("send_celebration_notification", {
      p_titulo: titulo,
      p_cuerpo: cuerpo,
    });
    if (rpcError) return NextResponse.json({ error: rpcError.message }, { status: 403 });
    const { data } = await supabase.rpc("get_all_push_subscriptions_public");
    subs = data ?? [];
  } else if (scope === "privado") {
    const { error: rpcError } = await supabase.rpc("notify_users", {
      target_ids: targetIds,
      p_titulo: titulo,
      p_cuerpo: cuerpo,
    });
    if (rpcError) return NextResponse.json({ error: rpcError.message }, { status: 403 });
    const { data } = await supabase.rpc("get_push_subscriptions_for_targets", { target_ids: targetIds });
    subs = data ?? [];
  } else {
    const { data } = await supabase
      .from("push_subscriptions")
      .select("owner_id,endpoint,p256dh,auth")
      .eq("owner_id", user.id);
    subs = data ?? [];
  }

  const urlPedida = typeof body?.url === "string" && /^\/dashboard(\/[a-z0-9_-]*)*$/i.test(body.url) ? body.url : null;
  const url = urlPedida ?? (scope === "celebracion" ? "/dashboard/equipo" : "/dashboard");
  const payload = JSON.stringify({ title: titulo, body: cuerpo, url });

  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload),
    ),
  );

  // Solo podemos limpiar suscripciones vencidas (404/410) que sean nuestras
  // — para las de otro dueño (caso broadcast) no hay permiso de borrado acá.
  const staleOwn = results
    .map((r, i) => ({ r, sub: subs[i] }))
    .filter(
      ({ r, sub }) =>
        r.status === "rejected" &&
        sub.owner_id === user.id &&
        [404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0),
    )
    .map(({ sub }) => sub.endpoint);

  if (staleOwn.length) {
    await supabase.from("push_subscriptions").delete().in("endpoint", staleOwn);
  }

  const sent = results.filter((r) => r.status === "fulfilled").length;
  return NextResponse.json({ sent, total: subs.length });
}
