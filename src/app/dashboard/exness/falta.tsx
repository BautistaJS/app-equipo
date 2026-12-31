"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag, Target } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/database.types";
import type { EstimacionCuenta } from "@/lib/exness-api";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const money = (n: number) => "US$" + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lote = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const mesLargo = (fecha: string) => new Date(`${fecha}T12:00:00`).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
const mesCorto = (d: Date) => d.toLocaleDateString("es-AR", { month: "short" }).replace(".", "");
const RANGOS = ["sin dato", "US$0 a 10", "US$10 a 50", "US$50 a 250", "US$250 a 1.000", "US$1.000 a 5.000", "más de US$5.000"];
/** Referencia si no hay ninguna operación de BTC para calcularla. */
const USD_POR_LOTE = 6;

type Estimacion = {
  porCuenta: Record<string, EstimacionCuenta>;
  general: { ops: number; lotes: number; reward: number };
  hora: string;
};

type Fila = Database["public"]["Functions"]["exness_falta_calificar"]["Returns"][number];

/** Quién falta calificar según Exness: cuánto spread le falta a cada cliente y cuánto tendría que operar en BTC. */
export default function Falta({ version }: { version: string }) {
  const [busqueda, setBusqueda] = useState("");
  const [verAnteriores, setVerAnteriores] = useState(false);
  const [datos, setDatos] = useState<Fila[] | null>(null);
  const [error, setError] = useState(false);
  const [est, setEst] = useState<Estimacion | null>(null);
  const [errorEst, setErrorEst] = useState(false);

  // Se vuelve a leer con cada sincronización.
  useEffect(() => {
    let vigente = true;
    createClient()
      .rpc("exness_falta_calificar")
      .then(({ data, error: err }) => {
        if (!vigente) return;
        if (err) return setError(true);
        setError(false);
        setDatos(data ?? []);
      });
    return () => {
      vigente = false;
    };
  }, [version]);

  // Primero las que menos les falta.
  const base = (datos ?? []).map((f) => ({ ...f, reward: Number(f.reward) })).sort((a, b) => a.meta - a.reward - (b.meta - b.reward));
  const pedido = base.map((f) => f.cuenta).sort().join(",");

  useEffect(() => {
    if (!pedido) return;
    let vigente = true;
    fetch("/api/exness/estimacion", { method: "POST" })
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

  if (error) return <div className={`${CARD} text-[13px] text-warn`}>Falta activar esta lista en la base de datos (migración 090).</div>;
  if (!datos) return <div className={`${CARD} text-[13px] text-ink-faint`}>Cargando…</div>;

  const hoy = new Date();
  const mesAnterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const desde = `${mesAnterior.getFullYear()}-${String(mesAnterior.getMonth() + 1).padStart(2, "0")}-01`;

  const q = busqueda.trim().toLowerCase();
  const filas = q ? base.filter((f) => [f.nombre, f.client_uid, ...f.cuentas].some((v) => v?.toLowerCase().includes(q))) : base;
  const recientes = filas.filter((f) => (f.creada ?? "") >= desde);
  const anteriores = filas.filter((f) => (f.creada ?? "") < desde);

  const general = est?.general;
  const usdGeneral = general && general.lotes > 0 ? general.reward / general.lotes : USD_POR_LOTE;
  const promGeneral = general && general.ops > 0 ? general.lotes / general.ops : null;

  const fila = (f: (typeof base)[number]) => {
    const { meta, reward: progreso } = f;
    const fraccion = Math.min(1, Math.max(0, progreso / meta));
    const e = est?.porCuenta[f.cuenta];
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
      <div key={f.client_uid} className="grid gap-x-6 gap-y-2 border-t border-line py-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] lg:items-center">
        <div className="min-w-0">
          {f.cliente_id ? (
            <Link href={`/dashboard/clientes/${f.cliente_id}`} className="inline-flex max-w-full items-center gap-1 text-[14px] font-bold hover:text-accent">
              <span className="truncate">{f.nombre}</span>
              <ArrowUpRight size={14} className="shrink-0" />
            </Link>
          ) : (
            <span className="text-[14px] font-bold">Sin cargar en Clientes</span>
          )}
          <div className="text-[12px] text-ink-faint">
            {f.creada ? `Cuenta abierta en ${mesLargo(f.creada)} · ` : ""}
            {f.cuenta}
          </div>
          {e?.opera && e.opera !== f.cuenta && <div className="text-[12px] font-semibold text-accent">Está operando con la {e.opera}</div>}
          <div className="text-[11px] text-ink-faint">ID {f.client_uid}</div>
          <div className="num text-[12px] font-semibold text-ink-soft">
            {f.fondeo != null ? `Depósito anotado ${money(Number(f.fondeo))}` : `Depósito según Exness: ${RANGOS[f.rango_deposito ?? 0]}`}
          </div>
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
            {money(progreso)} de {money(meta)} · Beneficio de Exness{f.estimada ? " · meta estimada" : ""}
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
            Cuentas abiertas en {mesCorto(mesAnterior)} y {mesCorto(hoy)} · Menor importe pendiente primero
          </div>
        </div>
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar nombre, cuenta o ID" aria-label="Buscar nombre, cuenta o ID" className="input w-full sm:w-64" />
      </div>

      <div className="mt-3">
        {recientes.length === 0 ? (
          <p className="border-t border-line py-3.5 text-[13px] text-ink-faint">No hay cuentas de estos dos meses pendientes de calificar.</p>
        ) : (
          recientes.map(fila)
        )}
        {anteriores.length > 0 && (
          <>
            <button type="button" onClick={() => setVerAnteriores(!verAnteriores)} className="w-full border-t border-line py-3 text-left text-[13px] font-semibold text-accent">
              {verAnteriores || q ? "Anteriores" : "Ver anteriores"} · {anteriores.length}
            </button>
            {(verAnteriores || !!q) && anteriores.map(fila)}
          </>
        )}
      </div>

      <p className="mt-3 border-t border-line pt-3 text-[12px] text-ink-faint">
        Sale de Exness: el avance es lo que te pagó de spread por todas las cuentas del mismo cliente. La meta depende del depósito:
        de 100 a 599 → US$15, de 600 a 999 → US$25, desde 1.000 → US$35. Exness solo informa el rango del depósito, así que cargá el
        fondeo en la ficha para que la meta sea exacta. Los lotes y operaciones son una estimación según sus operaciones de BTCUSD de
        los últimos 30 días; sin historial se usa {money(usdGeneral)} por lote.
      </p>
    </div>
  );
}
