import { createHash, createPrivateKey, sign, type KeyObject } from "node:crypto";

// API nueva de Exness (https://www.exness-api.com): cada pedido va firmado con Ed25519.
// Solo lectura: la app nunca escribe nada en Exness.

/** Encabezado DER de una clave privada Ed25519 (PKCS#8); detrás van los 32 bytes de la semilla. */
const PKCS8_ED25519 = "302e020100300506032b657004220420";

export function clavePrivada(secreto: string): KeyObject {
  const s = secreto.trim();
  if (s.includes("BEGIN")) return createPrivateKey(s.replace(/\\n/g, "\n"));
  // La clave que genera Exness son 128 caracteres hex: semilla (32 bytes) + clave pública.
  if (!/^[0-9a-fA-F]{64}([0-9a-fA-F]{64})?$/.test(s)) {
    throw new Error("EXNESS_API_SECRET no tiene el formato esperado (128 caracteres hexadecimales o un PEM).");
  }
  return createPrivateKey({ key: Buffer.from(PKCS8_ED25519 + s.slice(0, 64), "hex"), format: "der", type: "pkcs8" });
}

export function encabezados(apiKey: string, clave: KeyObject, path: string, timestamp = Date.now()) {
  const datos = Buffer.from(
    JSON.stringify({
      api_key: apiKey,
      idempotency_key: "",
      timestamp,
      sign_version: 1,
      method: "GET",
      path,
      body_hash: createHash("sha256").update("").digest("base64url"),
    }),
  );
  return {
    "User-Agent": "NextLevelCRM/1.0",
    "EXN-API-KEY": apiKey,
    "EXN-IDEMPOTENCY-KEY": "",
    "EXN-TIMESTAMP": String(timestamp),
    "EXN-SIGN-VERSION": "1",
    "EXN-DATA": datos.toString("base64url"),
    "EXN-SIGN": sign(null, datos, clave).toString("base64url"),
  };
}

export function exnessConfigurado() {
  return !!(process.env.EXNESS_API_KEY && process.env.EXNESS_API_SECRET && process.env.EXNESS_API_HOST);
}

/** Credenciales de la API: la general (variables de Vercel) o la que cargó cada persona. */
export type Credenciales = { apiKey: string; secreto: string; host: string };

export const credencialesGenerales = (): Credenciales => ({
  apiKey: process.env.EXNESS_API_KEY ?? "",
  secreto: process.env.EXNESS_API_SECRET ?? "",
  host: process.env.EXNESS_API_HOST ?? "",
});

const limpiarHost = (h: string) => h.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");

/** Una página de un reporte, firmada con las credenciales dadas. */
async function pedir<T>(cred: Credenciales, path: string): Promise<T[]> {
  const res = await fetch(`https://${limpiarHost(cred.host)}${path}`, {
    headers: encabezados(cred.apiKey.trim(), clavePrivada(cred.secreto), path),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) throw new Error(`Exness respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).data ?? [];
}

/** Pedido mínimo para comprobar que la clave, la firma y el host funcionan. */
export async function probarCredenciales(cred: Credenciales) {
  await pedir(cred, "/v1/partnership/reports/clients?limit=1&offset=0");
}

/** Trae todas las páginas de un reporte. */
async function reporte<T>(ruta: string, filtros = "", cred = credencialesGenerales()): Promise<T[]> {
  const filas: T[] = [];
  const limit = 1000;
  for (let offset = 0; offset < 100_000; offset += limit) {
    const data = await pedir<T>(cred, `/v1/partnership/reports/${ruta}?${filtros}limit=${limit}&offset=${offset}`);
    filas.push(...data);
    if (data.length < limit) break;
  }
  return filas;
}

type CuentaExness = {
  client_uid: string | null;
  client_account: string;
  client_account_type: string | null;
  platform: string | null;
  client_account_created: string | null;
  client_account_last_trade: string | null;
};

type ClienteExness = {
  client_uid: string;
  reg_date: string | null;
  ftd_received: boolean;
  ftt_made: boolean;
  deposit_amount: number | null;
  client_balance: number | null;
  trade_fn: string | null;
  reward_usd: string | null;
  last_week_failed_deposit_count: number | null;
};

// El reporte de cuentas trae solo los primeros 8 caracteres del ID de cliente.
const idCorto = (uid: string | null) => (uid ? uid.slice(0, 8) : "");
const soloFecha = (f: string | null) => (f ? f.slice(0, 10) : "");

export async function leerExness(cred = credencialesGenerales()) {
  const [cuentas, clientes] = await Promise.all([
    reporte<CuentaExness>("clients/accounts", "", cred),
    reporte<ClienteExness>("clients", "", cred),
  ]);
  return {
    cuentas: cuentas.map((c) => ({
      cuenta: String(c.client_account),
      uid: idCorto(c.client_uid),
      tipo: c.client_account_type ?? "",
      plataforma: c.platform ?? "",
      creada: soloFecha(c.client_account_created),
      ultima: soloFecha(c.client_account_last_trade),
    })),
    clientes: clientes.map((c) => ({
      uid: idCorto(c.client_uid),
      reg: soloFecha(c.reg_date),
      ftd: c.ftd_received,
      ftt: c.ftt_made,
      deposito: c.deposit_amount,
      saldo: c.client_balance,
      operacion: soloFecha(c.trade_fn),
      fallidos: c.last_week_failed_deposit_count,
      reward: Number(c.reward_usd) || 0,
    })),
  };
}

type RecompensaExness = {
  client_account: string | null;
  client_uid: string | null;
  reward_date: string;
  reward_usd: string;
  volume_lots: number;
};

/** Mes (YYYY-MM) al que pertenece una fecha de recompensa agrupada por mes. Se suman 12 horas para
 * que el corrimiento horario del servidor de Exness no lo mande al mes anterior. */
export function mesDeRecompensa(fecha: string) {
  return new Date(new Date(fecha).getTime() + 12 * 3_600_000).toISOString().slice(0, 7);
}

/** Lo que Exness te pagó de spread por cada cliente, este mes y el anterior (se paga todos los días). */
export async function leerRecompensas(cred = credencialesGenerales()) {
  const hoy = new Date();
  const desde = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const hasta = hoy.toISOString().slice(0, 10);
  const filas = await reporte<RecompensaExness>("rewards", `aggregate_by=month&reward_date_from=${desde}&reward_date_to=${hasta}&`, cred);
  return filas.map((r) => ({
    cuenta: r.client_account ?? "",
    uid: idCorto(r.client_uid),
    mes: mesDeRecompensa(r.reward_date),
    reward: Number(r.reward_usd),
    lotes: Number(r.volume_lots) || 0,
  }));
}

type OperacionExness = {
  client_account: string;
  symbol: string;
  volume_lots: number;
  open_date: string | null;
  close_date: string;
};

/** Como `reporte`, pero pide varias páginas a la vez (las operaciones son decenas de miles de filas). */
async function reporteParalelo<T>(ruta: string, filtros: string): Promise<T[]> {
  const cred = credencialesGenerales();
  const limit = 1000;
  const pagina = (offset: number) => pedir<T>(cred, `/v1/partnership/reports/${ruta}?${filtros}limit=${limit}&offset=${offset}`);
  const filas: T[] = [];
  const SIMULTANEAS = 5;
  for (let offset = 0; offset < 500_000; offset += limit * SIMULTANEAS) {
    const tandas = await Promise.all(Array.from({ length: SIMULTANEAS }, (_, i) => pagina(offset + i * limit)));
    for (const t of tandas) filas.push(...t);
    if (tandas.some((t) => t.length < limit)) break;
  }
  return filas;
}

/** Operaciones cerradas de tus clientes en los últimos `dias` días (Exness permite hasta 32 por pedido). */
export async function leerOperaciones(dias = 30) {
  const hasta = new Date();
  const desde = new Date(hasta.getTime() - dias * 86_400_000);
  const f = (d: Date) => d.toISOString().slice(0, 10);
  const filas = await reporteParalelo<OperacionExness>("orders", `date_from=${f(desde)}&date_to=${f(hasta)}&`);
  return { filas, desde: f(desde), hasta: f(hasta) };
}

export type EstimacionCuenta = {
  /** Cuentas de trading del mismo ID de cliente. */
  cuentas: number;
  numeros: string[];
  /** ID de cliente (8 caracteres) y la cuenta con la que operó más recientemente. */
  id: string;
  opera: string | null;
  /** Operaciones de BTCUSD cerradas en los últimos 30 días, sus lotes y lo que te pagaron. */
  ops: number;
  lotes: number;
  reward: number;
  ultima: string | null;
};

/** Cómo viene operando BTC cada cliente pendiente, para estimar cuánto le falta operar para calificar. */
export async function leerEstimacion(pedidas: string[], cred = credencialesGenerales()) {
  const todas = await reporte<CuentaExness>("clients/accounts", "", cred);
  const uidDe = new Map(todas.map((c) => [String(c.client_account), c.client_uid ?? ""]));
  const uids = new Set(pedidas.map((c) => uidDe.get(c)).filter(Boolean));
  const delCliente = todas.filter((c) => c.client_uid && uids.has(c.client_uid));

  const hasta = new Date().toISOString().slice(0, 10);
  const desde = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const numeros = delCliente.map((c) => String(c.client_account));
  const porUid = new Map<string, { ops: number; lotes: number; reward: number }>();
  const total = { ops: 0, lotes: 0, reward: 0 };
  const cierres = new Map<string, { cuenta: string; fecha: string }>();
  // El filtro por cuenta de Exness toma una sola por pedido: se consultan de a 8 a la vez.
  for (let i = 0; i < numeros.length; i += 8) {
    const tandas = await Promise.all(
      numeros.slice(i, i + 8).map((n) => reporte<OperacionExness & { reward_usd: number | string }>("orders", `date_from=${desde}&date_to=${hasta}&client_account=${encodeURIComponent(n)}&`, cred)),
    );
    for (const o of tandas.flat()) {
      const uid = uidDe.get(String(o.client_account));
      if (!uid) continue;
      if (o.close_date > (cierres.get(uid)?.fecha ?? "")) cierres.set(uid, { cuenta: String(o.client_account), fecha: o.close_date });
      if (!o.symbol.toUpperCase().startsWith("BTCUSD")) continue;
      const a = porUid.get(uid) ?? { ops: 0, lotes: 0, reward: 0 };
      for (const s of [a, total]) {
        s.ops++;
        s.lotes += Number(o.volume_lots) || 0;
        s.reward += Number(o.reward_usd) || 0;
      }
      porUid.set(uid, a);
    }
  }

  const porCuenta: Record<string, EstimacionCuenta> = {};
  for (const cuenta of pedidas) {
    const uid = uidDe.get(cuenta);
    if (!uid) continue;
    const suyas = delCliente.filter((c) => c.client_uid === uid);
    const ultima = suyas.reduce<string>((m, c) => ((c.client_account_last_trade ?? "") > m ? c.client_account_last_trade! : m), "");
    porCuenta[cuenta] = { cuentas: suyas.length, id: idCorto(uid), opera: cierres.get(uid)?.cuenta ?? null, numeros: suyas.map((c) => String(c.client_account)), ...(porUid.get(uid) ?? { ops: 0, lotes: 0, reward: 0 }), ultima: soloFecha(ultima) || null };
  }
  return { porCuenta, general: total };
}
