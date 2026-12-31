import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { Credenciales } from "@/lib/exness-api";

// Las claves de cada persona se guardan cifradas (AES-256-GCM) con una llave que solo está en Vercel.

export const supabaseServidor = () => createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

function llave() {
  const k = process.env.EXNESS_CRED_KEY;
  if (!k) throw new Error("Falta EXNESS_CRED_KEY en Vercel.");
  return createHash("sha256").update(k).digest();
}

export function cifrar(texto: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", llave(), iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString("base64");
}

export function descifrar(cifrado: string) {
  const b = Buffer.from(cifrado, "base64");
  const d = createDecipheriv("aes-256-gcm", llave(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

/** Solo hosts de Exness: la app no manda pedidos firmados a cualquier dirección. */
export function hostValido(entrada: string): string | null {
  const host = entrada.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!/^[a-z0-9.-]+$/.test(host)) return null;
  const general = (process.env.EXNESS_API_HOST ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const dominioGeneral = general.split(".").slice(-2).join(".");
  const dominio = host.split(".").slice(-2).join(".");
  return /(^|\.)exness(-api)?\.com$/.test(host) || (!!dominioGeneral && dominio === dominioGeneral) ? host : null;
}

export type Persona = { ownerId: string; cred: Credenciales };

/** Todas las personas con clave propia (solo desde el servidor). */
export async function leerPersonas(secret: string): Promise<Persona[]> {
  const { data, error } = await supabaseServidor().rpc("exness_cred_leer", { p_secret: secret });
  if (error) return []; // Sin la migración 091 todavía no hay claves por persona.
  return (data ?? []).flatMap((f) => {
    try {
      return [{ ownerId: f.owner_id, cred: { apiKey: f.api_key, secreto: descifrar(f.secreto_cifrado), host: f.host } }];
    } catch {
      return [];
    }
  });
}
