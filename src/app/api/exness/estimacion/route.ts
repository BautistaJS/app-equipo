import { NextResponse } from "next/server";
import { exnessConfigurado, leerEstimacion } from "@/lib/exness-api";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** "Falta calificar": operaciones de BTC de los clientes pendientes. Solo para administradores. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: perfil } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!perfil?.is_admin) return NextResponse.json({ error: "Solo un administrador puede consultar Exness." }, { status: 403 });

  const body = await req.json().catch(() => null);
  const cuentas: string[] = Array.isArray(body?.cuentas) ? body.cuentas.filter((c: unknown) => typeof c === "string" && /^\d{4,20}$/.test(c)).slice(0, 300) : [];
  if (!exnessConfigurado() || cuentas.length === 0) return NextResponse.json({ error: "No hay nada para consultar." }, { status: 400 });
  try {
    return NextResponse.json(await leerEstimacion(cuentas));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
