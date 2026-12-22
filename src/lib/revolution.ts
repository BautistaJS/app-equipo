// Corte de Revolution: el CSV "Detalle" que se baja del panel de afiliados (Comisiones → Descargar detalle CSV).
// Separado por ";", con comillas y con BOM al principio.

export type RevolutionCuenta = {
  owner_id: string;
  cuenta: string;
  origen: string | null;
  cuenta_trading: string | null;
  partner_origen: string | null;
  primer_deposito: string | null;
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
