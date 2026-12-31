import { NextResponse } from "next/server";
import { sincronizarExness, sincronizarPersona, sincronizarPersonas } from "@/lib/exness-sync";
import { leerPersonas } from "@/lib/exness-cred";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 300;

async function responder(secret: string) {
  const resultado = await sincronizarExness(secret);
  return NextResponse.json(resultado, { status: "error" in resultado ? 502 : 200 });
}

/** Reloj automático (Supabase, cada hora). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  // Primero la general y después cada clave personal.
  const resultado = await sincronizarExness(secret);
  const personas = await sincronizarPersonas(secret);
  return NextResponse.json({ ...resultado, personas }, { status: "error" in resultado ? 502 : 200 });
}

/** Botón "Sincronizar ahora": solo para administradores. */
export async function POST() {
  const secret = process.env.CRON_SECRET;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!secret || !user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const propia = (await leerPersonas(secret)).find((p) => p.ownerId === user.id);
  if (propia) {
    const resultado = await sincronizarPersona(secret, propia);
    return NextResponse.json(resultado, { status: "error" in resultado ? 502 : 200 });
  }
  const { data: perfil } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!perfil?.is_admin) return NextResponse.json({ error: "Solo un administrador puede sincronizar a mano." }, { status: 403 });
  return responder(secret);
}
