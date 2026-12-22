// Corte de Revolution: el CSV "Detalle" que se baja del panel de afiliados (Comisiones → Descargar detalle CSV).
// Separado por ";", con comillas y con BOM al principio.

export type RevolutionCuenta = {
  owner_id: string;
  cuenta: string;
  origen: string | null;
  cuenta_trading: string | null;
  partner_origen: string | null;
  primer_deposito: string | null;
  ultimo_fondeo: string | null;
  usuario_unico: string | null;
  estado: string | null;
  neto_d1: number | null;
  neto_acumulado: number | null;
  spread_mes: number;
  spread_20: number;
  spread_acumulado: number;
  comision_mes: number;
  cpa: string | null;
  detalle: string | null;
  corte: string | null;
};

export const ORIGEN_PROPIO = "Cuenta propia / Directa";
export const ORIGEN_EQUIPO = "Cliente de otro partner";

export const esFalsa = (c: Pick<RevolutionCuenta, "usuario_unico">) => /^falsa/i.test(c.usuario_unico ?? "");

/** "Pendiente de calificación" / "CPA reportado en 11-26" / falsa, en una sola palabra para mostrar. */
export function situacion(c: Pick<RevolutionCuenta, "usuario_unico" | "estado">): "falsa" | "pendiente" | "cpa" | "otro" {
  if (esFalsa(c)) return "falsa";
  const e = c.estado ?? "";
  if (/^cpa/i.test(e)) return "cpa";
  if (/pendiente/i.test(e)) return "pendiente";
  return "otro";
}

function leerCsv(texto: string, sep: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;
  const t = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (comillas) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          campo += '"';
          i++;
        } else comillas = false;
      } else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) {
      fila.push(campo);
      campo = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      fila.push(campo);
      campo = "";
      if (fila.some((x) => x !== "")) filas.push(fila);
      fila = [];
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some((x) => x !== "")) filas.push(fila);
  return filas;
}

const num = (v: string | undefined) => {
  const n = Number((v ?? "").replace(",", "."));
  return v && Number.isFinite(n) ? n : null;
};
const fecha = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const texto = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

/** Devuelve las cuentas del corte, o un mensaje de error si el archivo no es el CSV esperado. */
export function leerCorteRevolution(
  contenido: string,
  nombreArchivo: string,
  ownerId: string,
): { cuentas: RevolutionCuenta[]; corte: string | null } | { error: string } {
  const primera = contenido.split(/\r?\n/, 1)[0] ?? "";
  const sep = primera.split(";").length > primera.split(",").length ? ";" : ",";
  const filas = leerCsv(contenido, sep);
  if (filas.length < 2) return { error: "El archivo está vacío." };
  const idx = new Map(filas[0].map((h, i) => [h.trim().toLowerCase(), i]));
  const col = (nombre: string) => idx.get(nombre.toLowerCase());
  const iCuenta = col("Cuenta");
  const iUnico = col("Usuario único");
  const iSpread = col("Spread del mes");
  if (iCuenta === undefined || iUnico === undefined || iSpread === undefined) {
    return { error: "No parece el CSV de Revolution. Bajalo desde Comisiones → “Descargar detalle CSV”." };
  }
  const get = (f: string[], nombre: string) => {
    const i = col(nombre);
    return i === undefined ? undefined : f[i];
  };
  // La fecha del corte viene en el nombre ("Detalle_usuario_2026-12-15.csv"); si no, el último corte observado.
  let corte = nombreArchivo.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
  const porCuenta = new Map<string, RevolutionCuenta>();
  for (const f of filas.slice(1)) {
    const cuenta = (f[iCuenta] ?? "").trim();
    if (!cuenta) continue;
    for (const c of ["Corte del primer neto observado", "Corte del último refondeo observado"]) {
      const d = fecha(get(f, c));
      if (d && !nombreArchivo.match(/\d{4}-\d{2}-\d{2}/) && (!corte || d > corte)) corte = d;
    }
    porCuenta.set(cuenta, {
      owner_id: ownerId,
      cuenta,
      origen: texto(get(f, "Origen")),
      cuenta_trading: texto(get(f, "Cuenta Trading")),
      partner_origen: texto(get(f, "Partner de origen")),
      primer_deposito: fecha(get(f, "Primer depósito")),
      ultimo_fondeo: fecha(get(f, "Corte del último refondeo observado")) ?? fecha(get(f, "Primer depósito")),
      usuario_unico: texto(get(f, "Usuario único")),
      estado: texto(get(f, "Estado")),
      neto_d1: num(get(f, "Neto D+1")),
      neto_acumulado: num(get(f, "Neto acumulado")),
      spread_mes: num(get(f, "Spread del mes")) ?? 0,
      spread_20: num(get(f, "20% del spread")) ?? 0,
      spread_acumulado: num(get(f, "Spread acumulado")) ?? 0,
      comision_mes: num(get(f, "Comisión calculada del mes")) ?? 0,
      cpa: texto(get(f, "CPA / Comisión del partner")),
      detalle: texto(get(f, "Detalle de la comisión")),
      corte,
    });
  }
  const cuentas = Array.from(porCuenta.values()).map((c) => ({ ...c, corte }));
  if (cuentas.length === 0) return { error: "No encontré cuentas en el archivo." };
  return { cuentas, corte };
}

// Reglas del equipo (las mismas que usa el aviso en la base de datos).
// Medido como en el panel de Exness: lo que gana el partner (20% del spread acumulado) contra la meta
// que depende de lo depositado neto: de 100 a 599 → US$15, de 600 a 999 → US$25, desde 1.000 → US$35.
export const TRAMOS_META: [number, number][] = [
  [1000, 35],
  [600, 25],
  [100, 15],
];
export const FRACCION_CERCA = 0.4;
export const NETO_MINIMO = 100;
export const DIAS_SIN_CLIENTES = 20;

const diasEntre = (desde: string, hasta: Date) => Math.floor((hasta.getTime() - new Date(desde + "T00:00:00").getTime()) / 86_400_000);

/** Meta de spread para calificar según el neto depositado (null si todavía no llega a US$100). */
export const metaSpread = (neto: number | null) => TRAMOS_META.find(([min]) => (neto ?? 0) >= min)?.[1] ?? null;

/** Lo que lleva ganado el partner con esta cuenta. Sale de Exness (se actualiza cada hora); si Exness no la tiene,
 * del corte de Revolution (20% del spread acumulado). */
export const progresoSpread = (c: Pick<RevolutionCuenta, "spread_acumulado">, vivo?: number | null) =>
  vivo != null ? Math.round(vivo * 100) / 100 : Math.round(c.spread_acumulado * 20) / 100;

const candidata = (c: RevolutionCuenta) =>
  /^verdadera/i.test(c.usuario_unico ?? "") && /^pendiente/i.test(c.estado ?? "") && (c.neto_acumulado ?? 0) >= NETO_MINIMO;

/** Cuenta única, pendiente, con el 40% o más de la meta de spread cumplido. */
export function cercaDeCalificar(c: RevolutionCuenta, vivo?: number | null): { progreso: number; meta: number } | null {
  const meta = metaSpread(c.neto_acumulado);
  if (!candidata(c) || meta === null) return null;
  const progreso = progresoSpread(c, vivo);
  return progreso >= meta * FRACCION_CERCA && progreso < meta ? { progreso, meta } : null;
}

/** Cuántos días lleva un partner sin traer un cliente nuevo (primer depósito más reciente de sus cuentas, sin contar las falsas). */
export function sinTraerClientes(cuentasDelPartner: RevolutionCuenta[], hoy = new Date()): { dias: number; ultimo: string } | null {
  const fechas = cuentasDelPartner.filter((c) => !esFalsa(c) && c.primer_deposito).map((c) => c.primer_deposito as string);
  if (fechas.length === 0) return null;
  const ultimo = fechas.reduce((a, b) => (a > b ? a : b));
  const dias = diasEntre(ultimo, hoy);
  return dias > DIAS_SIN_CLIENTES ? { dias, ultimo } : null;
}

/** Cuentas únicas y pendientes con al menos US$100 de neto, con cuánto llevan de la meta de spread. */
export function faltaCalificar(cuentas: RevolutionCuenta[], vivos?: Map<string, number>) {
  const filas: { c: RevolutionCuenta; progreso: number; meta: number; fraccion: number }[] = [];
  for (const c of cuentas) {
    if (!candidata(c)) continue;
    const meta = metaSpread(c.neto_acumulado);
    if (meta === null) continue;
    const progreso = progresoSpread(c, vivos?.get(c.cuenta));
    filas.push({ c, progreso, meta, fraccion: progreso / meta });
  }
  return filas.sort((a, b) => b.fraccion - a.fraccion);
}
