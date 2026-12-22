import { NextResponse } from "next/server";
import { sincronizarRevolution } from "@/lib/revolution-sync";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 120;

async function responder(secret: string) {
  const resultado = await sincronizarRevolution(secret);
  return NextResponse.json(resultado, { status: "error" in resultado ? 502 : 200 });
}

/** Reloj automático (Supabase, dos veces por día). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return responder(secret);
}

/** Botón "Actualizar ahora": solo para administradores. */
export async function POST() {
  const secret = process.env.CRON_SECRET;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!secret || !user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!perfil?.is_admin) return NextResponse.json({ error: "Solo un administrador puede actualizar a mano." }, { status: 403 });
  return responder(secret);
}
