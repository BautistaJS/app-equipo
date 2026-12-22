"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fmtDateTime } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

type Cuenta = {
  cuenta: string;
  neto: number;
  rango_saldo: number | null;
  ops: number;
  lote_prom: number;
  min_prom: number | null;
  dias_activos: number;
  simbolos: Record<string, number>;
  actualizado: string;
};

const quemada = (c: Cuenta) => (c.rango_saldo ?? 9) <= 1;
const conSaldo = (c: Cuenta) => (c.rango_saldo ?? 0) >= 3;

const mediana = (v: number[]) => {
  if (v.length === 0) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const num = (n: number | null, dec = 2) => (n === null ? "—" : n.toLocaleString("es-AR", { maximumFractionDigits: dec }));

// Riesgo: tamaño del lote en relación con lo depositado.
const lotePorCien = (c: Cuenta) => c.lote_prom / (c.neto / 100);
const opsPorDia = (c: Cuenta) => c.ops / Math.max(1, c.dias_activos);

function instrumento(c: Cuenta) {
  const top = Object.entries(c.simbolos).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const s = top.toUpperCase();
  if (/XAU|GOLD/.test(s)) return "Oro";
  if (/BTC|ETH|LTC|XRP|SOL|DOGE|BNB|ADA|CRYPTO/.test(s)) return "Cripto";
  if (/US30|US500|USTEC|NAS|NDX|SPX|DAX|GER|DE30|DE40|UK100|JP225|DJI|HK50|FR40/.test(s)) return "Índices";
  if (/XAG|OIL|XTI|XBR|NGAS|BRENT/.test(s)) return "Plata y petróleo";
  return "Forex";
}

function minutos(m: number | null) {
  if (m === null) return "—";
  if (m < 90) return `${Math.round(m)} min`;
  if (m < 60 * 36) return `${num(m / 60, 1)} h`;
  return `${num(m / 1440, 1)} días`;
}

function porCuartiles(cuentas: Cuenta[], valor: (c: Cuenta) => number, etiqueta: (min: number, max: number) => string) {
  const orden = [...cuentas].sort((a, b) => valor(a) - valor(b));
  const n = orden.length;
  const cortes = [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4), n];
  return [0, 1, 2, 3].map((i) => {
    const g = orden.slice(cortes[i], cortes[i + 1]);
    const q = g.filter(quemada).length;
    return { etiqueta: etiqueta(valor(g[0]), valor(g[g.length - 1])), total: g.length, quemadas: q, pct: g.length ? Math.round((q / g.length) * 100) : 0 };
  });
}

function Barras({ titulo, filas }: { titulo: string; filas: { etiqueta: string; total: number; quemadas: number; pct: number }[] }) {
  return (
    <div>
      <div className="mb-1.5 text-[12px] font-semibold text-ink-soft">{titulo}</div>
      {filas.map((f) => (
        <div key={f.etiqueta} className="mb-1.5">
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="min-w-0 truncate">{f.etiqueta}</span>
            <span className="num flex-none text-ink-soft">
              {f.quemadas} de {f.total} · <b>{f.pct}%</b>
            </span>
          </div>
          <div className="mt-0.5 h-1.5 rounded-full bg-surface-2">
            <div className="h-1.5 rounded-full" style={{ width: `${Math.max(f.quemadas ? 3 : 0, f.pct)}%`, background: "var(--danger)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Compara cómo operan las cuentas quemadas contra las que tienen saldo, con las operaciones del último mes. */
export default function PorQue({ esAdmin }: { esAdmin: boolean }) {
  const supabase = createClient();
  const notify = useToast();
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null);
  const [actualizando, setActualizando] = useState(false);

  async function load() {
    const { data } = await supabase.rpc("exness_analisis_cuentas");
    setCuentas((data ?? []).map((r) => ({ ...r, neto: Number(r.neto), lote_prom: Number(r.lote_prom), min_prom: r.min_prom == null ? null : Number(r.min_prom) })));
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function actualizar() {
    setActualizando(true);
    try {
      const res = await fetch("/api/exness/analisis", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) notify(json.error ?? "No se pudo actualizar el análisis.", "error");
      else notify(`Listo: ${json.operaciones} operaciones de ${json.cuentas} cuentas.`);
    } catch {
      notify("No se pudo actualizar. Revisá tu conexión.", "error");
    }
    await load();
    setActualizando(false);
  }

  const boton = esAdmin && (
    <button type="button" onClick={actualizar} disabled={actualizando} className="btn-ghost text-[13px]">
      {actualizando ? "Analizando… (puede tardar un par de minutos)" : cuentas && cuentas.length > 0 ? "Actualizar análisis" : "Hacer el análisis"}
    </button>
  );

  if (!cuentas || cuentas.length === 0) {
    return (
      <div className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold">¿Por qué la queman?</h3>
          {boton}
        </div>
        <p className="mt-2 text-[13px] text-ink-faint">
          {cuentas === null
            ? "Cargando…"
            : "Todavía no se hizo el análisis. Baja las operaciones del último mes de tus clientes desde Exness y compara cómo operan los que se quemaron contra los que mantienen saldo."}
        </p>
      </div>
    );
  }

  const q = cuentas.filter(quemada);
  const s = cuentas.filter(conSaldo);
  const chico = cuentas.length < 20 || q.length < 5;
  const med = (g: Cuenta[], f: (c: Cuenta) => number | null) => mediana(g.map(f).filter((x): x is number => x !== null));
  const filasComparacion: [string, (c: Cuenta) => number | null, (n: number | null) => string][] = [
    ["Lote promedio por operación", (c) => c.lote_prom, (n) => num(n, 3)],
    ["Lotes por cada US$100 depositados", (c) => lotePorCien(c), (n) => num(n, 3)],
    ["Operaciones por día activo", (c) => opsPorDia(c), (n) => num(n, 1)],
    ["Duración de cada operación", (c) => c.min_prom, (n) => minutos(n)],
    ["Operaciones en el mes", (c) => c.ops, (n) => num(n, 0)],
  ];

  const ratio = porCuartiles(cuentas, lotePorCien, (a, b) => `${num(a, 3)} a ${num(b, 3)} lotes por US$100`);
  const freq = porCuartiles(cuentas, opsPorDia, (a, b) => `${num(a, 1)} a ${num(b, 1)} operaciones por día`);
  const instr = ["Oro", "Forex", "Índices", "Cripto", "Plata y petróleo"]
    .map((nombre) => {
      const g = cuentas.filter((c) => instrumento(c) === nombre);
      const k = g.filter(quemada).length;
      return { etiqueta: nombre, total: g.length, quemadas: k, pct: g.length ? Math.round((k / g.length) * 100) : 0 };
    })
    .filter((f) => f.total > 0);

  // Conclusión automática con lo que más se separa.
  const frases: string[] = [];
  if (!chico) {
    const peor = ratio[3];
    const mejor = ratio[0];
    if (peor.pct > mejor.pct) frases.push(`El 25% que opera con lotes más grandes para lo que depositó se quemó en el ${peor.pct}% de los casos; el 25% más prudente, en el ${mejor.pct}%.`);
    const f3 = freq[3];
    const f0 = freq[0];
    if (f3.pct > f0.pct + 10) frases.push(`Quienes operan más seguido (${f3.etiqueta}) se queman más: ${f3.pct}% contra ${f0.pct}% de los que operan poco.`);
    const peorInstr = [...instr].filter((f) => f.total >= 5).sort((a, b) => b.pct - a.pct)[0];
    if (peorInstr) frases.push(`El instrumento con más cuentas quemadas es ${peorInstr.etiqueta}: ${peorInstr.pct}% (${peorInstr.quemadas} de ${peorInstr.total}).`);
  }

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold">¿Por qué la queman?</h3>
          <p className="text-[12px] text-ink-faint">Operaciones cerradas del último mes · actualizado {fmtDateTime(cuentas[0].actualizado)}</p>
        </div>
        {boton}
      </div>

      <p className="mt-2 text-[13px]">
        Analicé <b>{cuentas.length}</b> cuentas que operaron: <b className="text-danger">{q.length} quemadas</b> (menos de US$10) y <b className="text-success">{s.length} con saldo</b> (más de US$50).
      </p>
      {chico && <p className="mt-1 text-[12px] text-warn">Son pocas cuentas para sacar conclusiones firmes: tomalo como una pista.</p>}

      {frases.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-[13px] font-semibold">
          {frases.map((f) => (
            <li key={f} className="mb-1">
              {f}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 overflow-x-auto">
        <div className="grid min-w-[420px] grid-cols-[1fr_auto_auto] gap-x-5 gap-y-1.5 text-[13px]">
          <span className="text-[11px] text-ink-faint">Cómo operan (valor típico)</span>
          <span className="text-right text-[11px] font-semibold text-danger">Quemadas</span>
          <span className="text-right text-[11px] font-semibold text-success">Con saldo</span>
          {filasComparacion.map(([nombre, f, fmt]) => (
            <div key={nombre} className="contents">
              <span>{nombre}</span>
              <span className="num text-right font-semibold">{fmt(med(q, f))}</span>
              <span className="num text-right font-semibold">{fmt(med(s, f))}</span>
            </div>
          ))}
        </div>
      </div>

      {cuentas.length >= 12 && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Barras titulo="Cuántas se queman según el tamaño del lote (de menor a mayor riesgo)" filas={ratio} />
          <Barras titulo="Cuántas se queman según qué tan seguido operan" filas={freq} />
          <Barras titulo="Cuántas se queman según el instrumento que más operan" filas={instr} />
        </div>
      )}

      <p className="mt-4 text-[12px] text-ink-faint">
        Ojo: Exness no informa el resultado de cada operación, el apalancamiento ni si usan stop loss, y solo entran cuentas que operaron en el último mes (las que se quemaron antes no figuran). Es una comparación, no una prueba de la causa.
      </p>
    </div>
  );
}
