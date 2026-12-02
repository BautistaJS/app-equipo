export function initials(nombre: string) {
  return nombre.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export function fmtMoney(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

/** Números grandes abreviados (90,2k / 1,2M) en vez de todos los dígitos — a partir
 * de 10 mil, para que no se corten en las tarjetas de KPI. El decimal se trunca
 * (no redondea) para que, por ejemplo, 90.280 dé "90,2k" y no "90,3k". */
export function fmtCompact(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) {
    const millones = n / 1_000_000;
    const texto = millones.toLocaleString("es-AR", { maximumFractionDigits: abs >= 10_000_000 ? 0 : 1 });
    return `${texto}M`;
  }
  if (abs >= 10_000) {
    // De 100k para arriba el decimal lo hace más ancho sin sumar nada útil (202,5k
    // vs 202k) y es lo que se cortaba en la tarjeta — ahí se trunca directo a entero.
    const conDecimal = abs < 100_000;
    const factor = conDecimal ? 10 : 1;
    const miles = Math.trunc((n / 1000) * factor) / factor;
    const texto = miles.toLocaleString("es-AR", { maximumFractionDigits: conDecimal ? 1 : 0 });
    return `${texto}k`;
  }
  return fmtMoney(n);
}

/** $X, o (X) entre paréntesis si es negativo — estilo contable, más claro que solo el signo "-". */
export function fmtMoneySigned(n: number | null | undefined, prefix = "$") {
  if (n == null || Number.isNaN(n)) return "—";
  const formatted = prefix + fmtMoney(Math.abs(n));
  return n < 0 ? `(${formatted})` : formatted;
}

/** Mes actual en horario local (YYYY-MM) — igual que todayLocalISO, toISOString()
 * se adelanta de mes apenas pasan las 21hs en Argentina (UTC-3) los últimos días
 * del mes, lo que rompía cosas como el aviso de cambio de mes mostrándose horas
 * antes de que el mes realmente terminara. */
export function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Fecha de hoy en horario local (YYYY-MM-DD) — a diferencia de toISOString(), no se
 * adelanta un día apenas pasan las 21hs en Argentina (UTC-3). */
export function todayLocalISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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

/** Fecha y hora local a partir de un timestamptz ISO (ej. de eventos de calendario). */
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "Últ. vez…" estilo WhatsApp, a partir de un timestamp ISO. */
export function lastSeenLabel(lastSeen: string | null | undefined): string {
  if (!lastSeen) return "Nunca se conectó";
  const d = new Date(lastSeen);
  const now = new Date();
  const diffMin = Math.floor((now.getTime() - d.getTime()) / 60000);

  if (diffMin < 1) return "Últ. vez hace un momento";
  if (diffMin < 60) return `Últ. vez hace ${diffMin} min`;

  const hora = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  const hoy = now.toDateString() === d.toDateString();
  if (hoy) return `Últ. vez hoy a las ${hora}`;

  const ayer = new Date(now);
  ayer.setDate(ayer.getDate() - 1);
  if (ayer.toDateString() === d.toDateString()) return `Últ. vez ayer a las ${hora}`;

  const fecha = d.toLocaleDateString("es-AR", { day: "2-digit", month: "short" });
  return `Últ. vez el ${fecha} a las ${hora}`;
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

/** Racha de días consecutivos con actividad, contando desde hoy (o ayer, si hoy todavía no cargó nada). */
export function computeStreak(datesISO: string[]): number {
  const set = new Set(datesISO);
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!set.has(cursor.toISOString().slice(0, 10))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!set.has(cursor.toISOString().slice(0, 10))) return 0;
  }
  let streak = 0;
  while (set.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Racha más larga dentro de una lista de fechas (no necesariamente la actual) — para insignias tipo "llegaste a 30 días" que no se pierden cuando la racha se corta. */
export function longestStreakInWindow(datesISO: string[]): number {
  const sorted = Array.from(new Set(datesISO)).sort();
  let best = 0;
  let current = 0;
  let prev: Date | null = null;
  for (const d of sorted) {
    const day = new Date(d + "T00:00:00");
    if (prev) {
      const diffDays = Math.round((day.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));
      current = diffDays === 1 ? current + 1 : 1;
    } else {
      current = 1;
    }
    best = Math.max(best, current);
    prev = day;
  }
  return best;
}

export function daysSince(dateISO: string | null | undefined): number | null {
  if (!dateISO) return null;
  const d = new Date(dateISO.slice(0, 10) + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((now.getTime() - d.getTime()) / (24 * 60 * 60 * 1000));
}

/** Días entre una fecha (YYYY-MM-DD) y el primer día de un mes (YYYY-MM). null si falta algún dato. */
export function daysToQualifyMonth(fecha: string | null, mesCalificacion: string | null): number | null {
  if (!fecha || !mesCalificacion) return null;
  const inicio = new Date(fecha + "T00:00:00");
  const [y, m] = mesCalificacion.split("-").map(Number);
  const finMes = new Date(y, m - 1, 1);
  const dias = Math.round((finMes.getTime() - inicio.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(0, dias);
}

export function streakBadge(streak: number): string {
  if (streak >= 30) return "🏆";
  if (streak >= 14) return "⚡";
  if (streak >= 7) return "🔥🔥";
  if (streak >= 3) return "🔥";
  return "";
}

export const CATEGORIA_ICON: Record<string, string> = {
  "Renta / Alquiler": "🏠",
  Supermercado: "🛒",
  Verdulería: "🥬",
  "Pollo / Carne": "🍗",
  Dietética: "💊",
  "Cuidado personal": "🧴",
  Publicidad: "📣",
  "Salidas a comer": "🍽️",
  "Apps / Suscripciones": "📱",
  Servicios: "💡",
  Transporte: "🚗",
  "Lavar ropa": "👕",
  Loreley: "🧹",
  Compras: "🛍️",
  Viajes: "✈️",
  Otros: "📦",
};

/** Ícono de una categoría de gasto — exacto si coincide con el catálogo, si no
 * busca una palabra clave en el texto (para categorías escritas a mano que no
 * están en la lista), y si no matchea nada usa el de "Otros". */
export function iconoCategoria(categoria: string | null | undefined): string {
  if (!categoria) return CATEGORIA_ICON.Otros;
  if (CATEGORIA_ICON[categoria]) return CATEGORIA_ICON[categoria];
  const texto = categoria.toLowerCase();
  const claves: [string, string][] = [
    ["renta", "🏠"],
    ["alquil", "🏠"],
    ["super", "🛒"],
    ["verdul", "🥬"],
    ["pollo", "🍗"],
    ["carne", "🍗"],
    ["dieteti", "💊"],
    ["farmac", "💊"],
    ["personal", "🧴"],
    ["public", "📣"],
    ["comer", "🍽️"],
    ["restaur", "🍽️"],
    ["app", "📱"],
    ["suscrip", "📱"],
    ["servici", "💡"],
    ["luz", "💡"],
    ["gas", "💡"],
    ["transp", "🚗"],
    ["nafta", "🚗"],
    ["uber", "🚗"],
    ["ropa", "👕"],
    ["compra", "🛍️"],
    ["viaje", "✈️"],
    ["vuelo", "✈️"],
    ["hotel", "✈️"],
  ];
  const match = claves.find(([clave]) => texto.includes(clave));
  return match ? match[1] : CATEGORIA_ICON.Otros;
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
  "Lavar ropa",
  "Loreley",
  "Compras",
  "Viajes",
  "Otros",
];

/** Lo que falta devolver de un retiro del ahorro. La sección ya no existe, pero la plata
 * que se sacó sigue sin estar, así que se sigue restando. */
export function pendienteDe(r: { monto: number; devuelto: number }) {
  return Math.max(0, Number(r.monto) - Number(r.devuelto));
}

/** Meses en los que gastaste más de lo que ganaste: la diferencia se descuenta del ahorro.
 * Solo cuenta meses con algún ingreso cargado (sin ingresos no se puede saber si hubo déficit),
 * y no vuelve a descontar lo que ya salió como retiro del ahorro en ese mes. */
export function mesesEnRojo(
  ingresos: { mes: string; monto_ars: number }[],
  finanzas: { tipo: string; fecha: string | null; monto: number }[],
  retiros: { fecha: string; monto: number; devuelto: number }[],
) {
  const sumar = (map: Map<string, number>, mk: string | null, n: number) => {
    if (mk) map.set(mk, (map.get(mk) ?? 0) + n);
  };
  const ganado = new Map<string, number>();
  const gastado = new Map<string, number>();
  const retirado = new Map<string, number>();
  ingresos.forEach((i) => sumar(ganado, i.mes, Number(i.monto_ars || 0)));
  finanzas.filter((f) => f.tipo === "gasto").forEach((f) => sumar(gastado, monthKey(f.fecha), Number(f.monto || 0)));

  retiros.forEach((r) => sumar(retirado, monthKey(r.fecha), pendienteDe(r)));

  const meses: { mes: string; ingreso: number; gasto: number; deficit: number }[] = [];
  const sinIngresos: string[] = [];
  gastado.forEach((gasto, mes) => {
    if (mes > currentMonthKey()) return;
    const ingreso = ganado.get(mes) ?? 0;
    if (ingreso <= 0) {
      sinIngresos.push(mes);
      return;
    }
    const deficit = gasto - ingreso - (retirado.get(mes) ?? 0);
    if (deficit > 0) meses.push({ mes, ingreso, gasto, deficit });
  });
  meses.sort((a, b) => (a.mes < b.mes ? 1 : -1));
  sinIngresos.sort().reverse();
  return { meses, sinIngresos, total: meses.reduce((a, m) => a + m.deficit, 0) };
}
