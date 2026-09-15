export function initials(nombre: string) {
  return nombre.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export function fmtMoney(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

export function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

export function monthKey(iso: string | null | undefined) {
  return iso ? iso.slice(0, 7) : null;
}

export function previousMonthKey(key: string) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return d.toISOString().slice(0, 7);
}

/** % de variación de `curr` respecto a `prev`. null si no hay base de comparación. */
export function pctChange(curr: number, prev: number): number | null {
  if (prev === 0) return curr === 0 ? null : 100;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

export function monthLabel(key: string | null | undefined) {
  if (!key) return "—";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
}

export function monthLabelShort(key: string | null | undefined) {
  if (!key) return "—";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-AR", { month: "short" }).replace(".", "");
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso + "T00:00:00").toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Comisión automática por tramo de fondeo (Exness): 300→50, 600→100, 1000→200 USD. */
export function parseFondeoUSD(v: string | number | null | undefined): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const m = String(v).replace(/[.,](?=\d{3}\b)/g, "").match(/[\d.]+/);
  return m ? parseFloat(m[0]) : null;
}

export function commissionForFondeo(v: string | number | null | undefined): number | null {
  const n = parseFondeoUSD(v);
  if (n == null) return null;
  if (n >= 1000) return 200;
  if (n >= 600) return 100;
  if (n >= 300) return 50;
  return null;
}

export const CATEGORIAS_GASTO = [
  "Renta / Alquiler",
  "Supermercado",
  "Verdulería",
  "Pollo / Carne",
  "Dietética",
  "Cuidado personal",
  "Publicidad",
  "Salidas a comer",
  "Apps / Suscripciones",
  "Servicios",
  "Transporte",
  "Loreley",
  "Otros",
];
