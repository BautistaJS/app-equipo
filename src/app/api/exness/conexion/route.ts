import { NextResponse } from "next/server";
import { clavePrivada, probarCredenciales } from "@/lib/exness-api";
import { cifrar, hostValido, supabaseServidor } from "@/lib/exness-cred";
import { sincronizarPersona } from "@/lib/exness-sync";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 120;

async function usuario() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

const error = (mensaje: string, status = 400) => NextResponse.json({ error: mensaje }, { status });

/** Guarda la clave de Exness de quien está conectado, después de comprobar que funciona. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const user = await usuario();
  if (!secret || !user) return error("No autorizado", 401);

  const body = await req.json().catch(() => null);
  const apiKey = String(body?.apiKey ?? "").trim();
  const secreto = String(body?.secreto ?? "").trim();
  const host = hostValido(String(body?.host ?? ""));
  if (!apiKey || apiKey.length > 300 || !secreto || secreto.length > 2000) return error("Completá la API key y la clave privada.");
  if (!host) return error("El host no es de Exness. Copialo de DNS Hostnames (por ejemplo api.exness.com).");

  const cred = { apiKey, secreto, host };
  try {
    clavePrivada(secreto);
  } catch {
    return error("La clave privada no tiene el formato esperado: son 128 caracteres que Exness muestra al crear la clave.");
  }
  try {
    await probarCredenciales(cred);
  } catch (e) {
    const detalle = (e as Error).message;
    return error(
      /respondió 40[13]/.test(detalle)
        ? "Exness rechazó la clave. Revisá que sea de Partnership (lectura), que no tenga IPs restringidas y que no esté vencida."
        : `No se pudo conectar con Exness. Revisá el host. (${detalle.slice(0, 120)})`,
    );
  }

  const { error: err } = await supabaseServidor().rpc("exness_cred_guardar", {
    p_secret: secret,
    p_owner: user.id,
    p_key: apiKey,
    p_cifrado: cifrar(secreto),
    p_host: host,
  });
  if (err) return error(/exness_cred_guardar/.test(err.message) ? "Falta correr la migración 091." : err.message, 500);
  const resultado = await sincronizarPersona(secret, { ownerId: user.id, cred });
  return NextResponse.json(resultado);
}

export async function DELETE() {
  const secret = process.env.CRON_SECRET;
  const user = await usuario();
  if (!secret || !user) return error("No autorizado", 401);
  const { error: err } = await supabaseServidor().rpc("exness_cred_borrar", { p_secret: secret, p_owner: user.id });
  if (err) return error(err.message, 500);
  return NextResponse.json({ ok: true });
}
