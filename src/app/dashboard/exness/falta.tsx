"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag, Target } from "lucide-react";
import { ORIGEN_EQUIPO, faltaCalificar, type RevolutionCuenta } from "@/lib/revolution";
import type { EstimacionCuenta } from "@/lib/exness-api";
import EmptyState from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const money = (n: number) => "US$" + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lote = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const mesLargo = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
const mesCorto = (d: Date) => d.toLocaleDateString("es-AR", { month: "short" }).replace(".", "");
/** Referencia si no hay ninguna operación de BTC para calcularla. */
const USD_POR_LOTE = 6;

type Estimacion = {
  porCuenta: Record<string, EstimacionCuenta>;
  general: { ops: number; lotes: number; reward: number };
  hora: string;
};

/** Quién falta calificar: cuánto le falta a cada cuenta y cuánto tendría que operar en BTC para llegar. */
export default function Falta({
  cuentas,
  clientes,
  vivos,
}: {
  cuentas: RevolutionCuenta[];
  clientes: Map<string, { id: string; nombre: string }>;
  vivos: Map<string, number>;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [verAnteriores, setVerAnteriores] = useState(false);
  const [est, setEst] = useState<Estimacion | null>(null);
  const [errorEst, setErrorEst] = useState(false);

  // Solo cuentas tuyas que todavía no llegaron a la meta, primero las que menos les falta.
  const base = faltaCalificar(cuentas, vivos)
    .filter((f) => f.c.origen !== ORIGEN_EQUIPO && f.fraccion < 1)
    .sort((a, b) => a.meta - a.progreso - (b.meta - b.progreso));
  const pedido = base.map((f) => f.c.cuenta).sort().join(",");

  useEffect(() => {
    if (!pedido) return;
    let vigente = true;
    fetch("/api/exness/estimacion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cuentas: pedido.split(",") }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const json = await res.json();
        if (vigente) setEst({ ...json, hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }) });
      })
      .catch(() => vigente && setErrorEst(true));
    return () => {
      vigente = false;
    };
  }, [pedido]);

  if (cuentas.length === 0) {
    return (
      <div className={CARD}>
        <EmptyState variant="chart" title="Todavía no hay un corte de Revolution" subtitle="Se carga en la pestaña Revolution (Actualizar ahora)." />
      </div>
    );
  }

  const hoy = new Date();
  const mesAnterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const desde = `${mesAnterior.getFullYear()}-${String(mesAnterior.getMonth() + 1).padStart(2, "0")}-01`;

  const q = busqueda.trim().toLowerCase();
  /** La ficha puede estar cargada con cualquiera de las cuentas del cliente. */
  const fichaDe = (cuenta: string) => clientes.get(cuenta) ?? est?.porCuenta[cuenta]?.numeros.map((n) => clientes.get(n)).find(Boolean);
  const filas = q
    ? base.filter((f) => {
        const e = est?.porCuenta[f.c.cuenta];
        return [f.c.cuenta, e?.id, ...(e?.numeros ?? []), fichaDe(f.c.cuenta)?.nombre].some((v) => v?.toLowerCase().includes(q));
      })
    : base;
  const recientes = filas.filter((f) => (f.c.primer_deposito ?? "") >= desde);
  const anteriores = filas.filter((f) => (f.c.primer_deposito ?? "") < desde);

  const general = est?.general;
  const usdGeneral = general && general.lotes > 0 ? general.reward / general.lotes : USD_POR_LOTE;
  const promGeneral = general && general.ops > 0 ? general.lotes / general.ops : null;

  const fila = ({ c, progreso, meta, fraccion }: (typeof base)[number]) => {
    const e = est?.porCuenta[c.cuenta];
    const cli = fichaDe(c.cuenta);
    const falta = meta - progreso;
    const pct = Math.floor(fraccion * 100);
    // Ámbar mientras recién empieza; verde desde el 40% (cerca de calificar).
    const color = fraccion >= 0.4 ? "var(--accent)" : "var(--warn)";
    const propio = !!e && e.lotes > 0 && e.reward > 0;
    const usdLote = propio ? e.reward / e.lotes : usdGeneral;
    const prom = e && e.ops > 0 && e.lotes > 0 ? e.lotes / e.ops : promGeneral;
    const lotes = falta / usdLote;
    const ops = prom ? Math.max(1, Math.ceil(lotes / prom)) : null;
    const dias = e?.ultima ? Math.floor((hoy.getTime() - new Date(`${e.ultima}T12:00:00`).getTime()) / 86_400_000) : null;
    return (
      <div key={c.cuenta} className="grid gap-x-6 gap-y-2 border-t border-line py-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] lg:items-center">
        <div className="min-w-0">
          {cli ? (
            <Link href={`/dashboard/clientes/${cli.id}`} className="inline-flex max-w-full items-center gap-1 text-[14px] font-bold hover:text-accent">
              <span className="truncate">{cli.nombre}</span>
              <ArrowUpRight size={14} className="shrink-0" />
            </Link>
          ) : (
            <span className="text-[14px] font-bold">{est || errorEst ? "Sin cargar en Clientes" : "Buscando nombre…"}</span>
          )}
          <div className="text-[12px] text-ink-faint">
            {c.primer_deposito ? `Fondeó en ${mesLargo(c.primer_deposito)} · ` : ""}
            {c.cuenta}
          </div>
          {e?.opera && e.opera !== c.cuenta && <div className="text-[12px] font-semibold text-accent">Está operando con la {e.opera}</div>}
          {e && <div className="text-[11px] text-ink-faint">ID {e.id}</div>}
          <div className="num text-[12px] font-semibold text-ink-soft">Depósito neto {money(c.neto_acumulado ?? 0)}</div>
          {dias !== null && dias >= 4 && <div className="text-[12px] text-warn">No opera hace {dias} días</div>}
        </div>

        <div>
          <span className="num text-[15px] font-bold">Faltan {money(falta)}</span>
          {/* Barra con un marcador en el avance actual y la meta al final. */}
          <div className="my-1 flex items-center gap-2">
            <div
              role="progressbar"
              aria-label="Avance para calificar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              className="relative h-7 flex-1"
            >
              <div className="absolute inset-x-0 top-[11px] h-1.5 rounded-full bg-surface-2" />
              <div className="absolute left-0 top-[11px] h-1.5 rounded-full" style={{ width: `${fraccion * 100}%`, background: color }} />
              <span
                className="num absolute top-[3px] w-10 rounded-full text-center text-[12px] font-bold leading-[22px] text-[#06281b]"
                style={{ left: `clamp(0px, calc(${fraccion * 100}% - 20px), calc(100% - 40px))`, background: color }}
              >
                {pct}%
              </span>
            </div>
            <Flag size={15} className="shrink-0 text-ink-faint" />
            <span className="num shrink-0 text-[12px] text-ink-faint">US${meta}</span>
          </div>
          <div className="num text-[11px] text-ink-faint">
            {money(progreso)} de {money(meta)} · Beneficio de Exness
          </div>
          {e && (
            <div className="text-[11px] text-ink-faint">
              {e.cuentas} {e.cuentas === 1 ? "cuenta" : "cuentas"} · Consulta {est.hora}
            </div>
          )}
        </div>

        <div>
          {est ? (
            <>
              <div className="num text-[13px] font-bold text-accent">
                ≈ {lote(lotes)} lotes de BTC{ops ? ` · ≈ ${ops} ${ops === 1 ? "operación" : "operaciones"}` : ""}
              </div>
              {prom && (
                <div className="text-[11px] text-ink-faint">
                  {e && e.ops > 0
                    ? `Su promedio: ${lote(prom)} lotes por operación`
                    : `Sin BTC en 30 días: promedio general de ${lote(prom)} lotes`}
                </div>
              )}
            </>
          ) : (
            <div className="text-[12px] text-ink-faint">{errorEst ? "No se pudo consultar Exness." : "Calculando…"}</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[16px] font-bold">
            <Target size={18} className="text-accent" />
            Próximos a calificar
            <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-[12px]">{recientes.length}</span>
          </div>
          <div className="text-[12px] text-ink-faint">
            Primeros depósitos de {mesCorto(mesAnterior)} y {mesCorto(hoy)} · Menor importe pendiente primero
          </div>
        </div>
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar nombre, cuenta o ID" aria-label="Buscar nombre, cuenta o ID" className="input w-full sm:w-64" />
      </div>

      <div className="mt-3">
        {recientes.length === 0 ? (
          <p className="border-t border-line py-3.5 text-[13px] text-ink-faint">No hay depósitos de estos dos meses pendientes de calificar.</p>
        ) : (
          recientes.map(fila)
        )}
        {anteriores.length > 0 && (
          <>
            <button type="button" onClick={() => setVerAnteriores(!verAnteriores)} className="w-full border-t border-line py-3 text-left text-[13px] font-semibold text-accent">
              {verAnteriores || q ? "Anteriores" : "Ver anteriores"} · {anteriores.length}
            </button>
            {(verAnteriores || q) && anteriores.map(fila)}
          </>
        )}
      </div>

      <p className="mt-3 border-t border-line pt-3 text-[12px] text-ink-faint">
        El beneficio es lo que te pagó Exness por todas las cuentas del mismo cliente. Los lotes y operaciones son una estimación según
        sus operaciones de BTCUSD de los últimos 30 días; sin historial se usa {money(usdGeneral)} por lote. La meta depende de lo
        depositado: de 100 a 599 → US$15, de 600 a 999 → US$25, desde 1.000 → US$35.
      </p>
    </div>
  );
}
