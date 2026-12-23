// Cálculos del resumen del mes y de la calidad por partner. Sin acceso a la base: reciben los datos ya leídos.
import { NETO_MINIMO, ORIGEN_EQUIPO, esFalsa, type RevolutionCuenta } from "@/lib/revolution";

export type ReporteDatos = {
  spread: { mes: string; usd: number; lotes: number; clientes: number }[];
  clientes: { registro: string | null; ftd: boolean; ftt: boolean; ultima: string | null; califico: boolean }[];
  saldos: Record<string, number>;
  dejaron: Record<string, number>;
  quemadas: Record<string, number>;
  cpa: Record<string, number>;
};

export function mesAnterior(mes: string) {
  const [y, m] = mes.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** La fecha cae en ese mes y no pasa del día de corte: así un mes a medias se compara con el mismo tramo del anterior. */
const enTramo = (fecha: string | null, mes: string, hastaDia: number) => !!fecha && fecha.startsWith(mes) && Number(fecha.slice(8, 10)) <= hastaDia;

/** "CPA reportado en 11-26" → "2026-11". */
export function mesDeCpa(estado: string | null) {
  const m = (estado ?? "").match(/^cpa.*?(\d{2})-(\d{2})\s*$/i);
  return m ? `20${m[2]}-${m[1]}` : null;
}

export const registrados = (d: ReporteDatos, mes: string, hastaDia: number) => d.clientes.filter((c) => enTramo(c.registro, mes, hastaDia)).length;

const depositosDelTramo = (cuentas: RevolutionCuenta[], mes: string, hastaDia: number) =>
  cuentas.filter((c) => c.origen !== "Bono personal" && enTramo(c.primer_deposito, mes, hastaDia));

export function depositantes(cuentas: RevolutionCuenta[], mes: string, hastaDia: number) {
  const filas = depositosDelTramo(cuentas, mes, hastaDia);
  return { validos: filas.filter((c) => !esFalsa(c)).length, falsas: filas.filter(esFalsa).length };
}

export const calificadas = (cuentas: RevolutionCuenta[], mes: string) => cuentas.filter((c) => mesDeCpa(c.estado) === mes).length;

export type Cohorte = "actual" | "anterior" | "90";

/** Registrados → depositaron → operaron, y de los que operaron: cuántos calificaron y cuántos siguen activos (30 días). */
export function embudo(d: ReporteDatos, cohorte: Cohorte, hoy: string) {
  const mes = hoy.slice(0, 7);
  const limite = (dias: number) => new Date(new Date(hoy + "T00:00:00Z").getTime() - dias * 86_400_000).toISOString().slice(0, 10);
  const desde90 = limite(90);
  const desde30 = limite(30);
  const grupo = d.clientes.filter((c) => {
    if (!c.registro) return false;
    if (cohorte === "90") return c.registro >= desde90;
    return c.registro.startsWith(cohorte === "actual" ? mes : mesAnterior(mes));
  });
  const depositaron = grupo.filter((c) => c.ftd);
  const operaron = depositaron.filter((c) => c.ftt);
  return {
    registrados: grupo.length,
    depositaron: depositaron.length,
    operaron: operaron.length,
    calificaron: operaron.filter((c) => c.califico).length,
    activos: operaron.filter((c) => c.ultima && c.ultima >= desde30).length,
  };
}

export type CalidadPartner = {
  partner: string;
  cuentas: number;
  nuevas: number;
  falsas: number;
  pctFalsas: number;
  pctCalificadas: number | null;
  pctOperan: number | null;
  spreadPorCliente: number;
  spreadMes: number;
  pctQuemadas: number | null;
  conSaldo: number;
};

const pct = (parte: number, total: number) => (total ? Math.round((parte / total) * 100) : null);

/** Una fila por partner (tus cuentas van con tu nombre). Los porcentajes, salvo el de falsas, son sobre cuentas verdaderas. */
export function calidadPorPartner(cuentas: RevolutionCuenta[], saldos: Record<string, number>, miNombre: string, mes: string): CalidadPartner[] {
  const grupos = new Map<string, RevolutionCuenta[]>();
  for (const c of cuentas) {
    if (c.origen === "Bono personal") continue;
    const k = c.origen === ORIGEN_EQUIPO ? (c.partner_origen ?? "Sin partner") : miNombre;
    const g = grupos.get(k);
    if (g) g.push(c);
    else grupos.set(k, [c]);
  }
  return Array.from(grupos, ([partner, todas]) => {
    const reales = todas.filter((c) => !esFalsa(c));
    const falsas = todas.length - reales.length;
    const spreadMes = reales.reduce((a, c) => a + Number(c.spread_mes), 0);
    // Quemada: depositó US$100 o más y Exness informa saldo de 0 a 10. Solo se cuentan las que Exness muestra.
    const medibles = reales.filter((c) => (c.neto_acumulado ?? 0) >= NETO_MINIMO && saldos[c.cuenta] != null);
    return {
      partner,
      cuentas: todas.length,
      nuevas: reales.filter((c) => c.primer_deposito?.startsWith(mes)).length,
      falsas,
      pctFalsas: pct(falsas, todas.length) ?? 0,
      pctCalificadas: pct(reales.filter((c) => /^cpa/i.test(c.estado ?? "")).length, reales.length),
      pctOperan: pct(reales.filter((c) => Number(c.spread_mes) > 0).length, reales.length),
      spreadPorCliente: reales.length ? spreadMes / reales.length : 0,
      spreadMes,
      pctQuemadas: pct(medibles.filter((c) => saldos[c.cuenta] <= 1).length, medibles.length),
      conSaldo: medibles.length,
    };
  }).sort((a, b) => b.spreadMes - a.spreadMes);
}
