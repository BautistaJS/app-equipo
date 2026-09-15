// Utilidades compartidas para importar planillas Excel/CSV a cualquier
// sección de la app (Finanzas, Rendimiento anual, etc). El de Clientes tiene
// su propia copia porque fue el primero en escribirse — misma idea.

export function normalize(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[$%#()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchColumn(header: string, matchers: Record<string, string[]>): string | null {
  const h = normalize(header);
  if (!h) return null;
  for (const [field, keywords] of Object.entries(matchers)) {
    if (keywords.some((k) => h.includes(k))) return field;
  }
  return null;
}

export function cleanNumericStr(v: unknown): string {
  if (v == null || v === "") return "";
  if (typeof v === "number") return String(v);
  const s = String(v).trim().replace(/[^\d.,-]/g, "");
  if (!s) return "";
  const dec = s.includes(",") && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, "");
  const n = Number(dec);
  return isNaN(n) ? s : String(n);
}

export function cleanTextStr(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

export function toDateStr(v: unknown): string {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  // AAAA-MM-DD / AAAA/MM/DD (ISO — lo que exportan apps que escriben la
  // fecha como texto plano en vez de como celda de fecha de Excel)
  const iso = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (iso) {
    const [, y, mo, d] = iso;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // DD/MM/AAAA o DD-MM-AAAA, formato común en planillas argentinas
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const [, d, mo, y] = m;
    const year = y.length === 2 ? "20" + y : y;
    return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return "";
}

const MESES_ES: Record<string, string> = {
  ene: "01",
  enero: "01",
  feb: "02",
  febrero: "02",
  mar: "03",
  marzo: "03",
  abr: "04",
  abril: "04",
  may: "05",
  mayo: "05",
  jun: "06",
  junio: "06",
  jul: "07",
  julio: "07",
  ago: "08",
  agosto: "08",
  sep: "09",
  sept: "09",
  set: "09",
  septiembre: "09",
  setiembre: "09",
  oct: "10",
  octubre: "10",
  nov: "11",
  noviembre: "11",
  dic: "12",
  diciembre: "12",
};

export function toMonthStr(v: unknown): string {
  const fecha = toDateStr(v);
  if (fecha) return fecha.slice(0, 7);
  const s = String(v ?? "").trim();
  const m = s.match(/^(\d{4})[/-](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  const m2 = s.match(/^(\d{1,2})[/-](\d{4})$/);
  if (m2) return `${m2[2]}-${m2[1].padStart(2, "0")}`;
  // "Enero 2026", "enero de 2026", "Ene 2026", "ENERO-2026", etc.
  const named = normalize(s).match(/^([a-z]+)\.?\s*(?:de\s+)?[/-]?\s*(\d{4})$/);
  if (named) {
    const mm = MESES_ES[named[1]];
    if (mm) return `${named[2]}-${mm}`;
  }
  return "";
}

export type ColumnMapResult = {
  headerRowIdx: number;
  map: Record<number, string>;
  detected: Record<string, string>; // campo -> encabezado original
};

/** Busca, entre las primeras filas, la que más columnas conocidas reconozca. */
export function detectHeaderRow(rows: unknown[][], matchers: Record<string, string[]>): ColumnMapResult | null {
  let headerRowIdx = -1;
  let bestScore = 0;
  let bestMap: Record<number, string> = {};

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const map: Record<number, string> = {};
    let score = 0;
    (rows[r] || []).forEach((cell, c) => {
      const field = matchColumn(String(cell ?? ""), matchers);
      if (field && map[c] === undefined && !Object.values(map).includes(field)) {
        map[c] = field;
        score++;
      }
    });
    if (score > bestScore) {
      bestScore = score;
      bestMap = map;
      headerRowIdx = r;
    }
  }

  if (headerRowIdx === -1 || bestScore === 0) return null;

  const headerRow = rows[headerRowIdx] || [];
  const detected: Record<string, string> = {};
  for (const [colIdx, field] of Object.entries(bestMap)) {
    detected[field] = cleanTextStr(headerRow[Number(colIdx)]) || `columna ${Number(colIdx) + 1}`;
  }

  return { headerRowIdx, map: bestMap, detected };
}

export function cellGetter(row: unknown[], map: Record<number, string>) {
  return (field: string) => {
    const idx = Object.entries(map).find(([, f]) => f === field)?.[0];
    return idx != null ? row[Number(idx)] : undefined;
  };
}
