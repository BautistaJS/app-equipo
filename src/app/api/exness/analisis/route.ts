import { NextResponse } from "next/server";
import { analizarOperaciones } from "@/lib/exness-analisis";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Botón "Actualizar análisis": solo para administradores. */
export async function POST() {
  const secret = process.env.CRON_SECRET;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!secret || !user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!perfil?.is_admin) return NextResponse.json({ error: "Solo un administrador puede actualizar el análisis." }, { status: 403 });
  const resultado = await analizarOperaciones(secret);
  return NextResponse.json(resultado, { status: "error" in resultado ? 502 : 200 });
}
