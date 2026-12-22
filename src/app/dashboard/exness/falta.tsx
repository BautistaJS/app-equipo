"use client";

import { useState } from "react";
import Link from "next/link";
import { ORIGEN_EQUIPO, faltaCalificar, type RevolutionCuenta } from "@/lib/revolution";
import EmptyState from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const money = (n: number) => "US$" + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const entero = (n: number) => "US$" + n.toLocaleString("es-AR", { maximumFractionDigits: 0 });
const POR_PAGINA = 40;

type Filtro = "todos" | "mios" | "equipo";

/** Quién falta calificar: cuentas con US$100 o más de neto y cuánto llevan de la meta de spread. */
export default function Falta({ cuentas, clientes, vivos }: { cuentas: RevolutionCuenta[]; clientes: Map<string, { id: string; nombre: string }>; vivos: Map<string, number> }) {
  const [filtro, setFiltro] = useState<Filtro>("mios");
  const [busqueda, setBusqueda] = useState("");
  const [cantidad, setCantidad] = useState(POR_PAGINA);

  const todas = faltaCalificar(cuentas, vivos);
  const esEquipo = (c: RevolutionCuenta) => c.origen === ORIGEN_EQUIPO;
  const mios = todas.filter((f) => !esEquipo(f.c));
  const equipo = todas.filter((f) => esEquipo(f.c));
  const base = filtro === "mios" ? mios : filtro === "equipo" ? equipo : todas;
  const q = busqueda.trim().toLowerCase();
  const filas = q
    ? base.filter((f) => f.c.cuenta.includes(q) || (clientes.get(f.c.cuenta)?.nombre ?? "").toLowerCase().includes(q) || (f.c.partner_origen ?? "").toLowerCase().includes(q))
    : base;

  if (cuentas.length === 0) {
    return (
      <div className={CARD}>
        <EmptyState variant="chart" title="Todavía no hay un corte de Revolution" subtitle="Se carga en la pestaña Revolution (Actualizar ahora)." />
      </div>
    );
  }

  const cumplidas = base.filter((f) => f.fraccion >= 1).length;
  const casi = base.filter((f) => f.fraccion >= 0.7 && f.fraccion < 1).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          [base.length, "faltan calificar"],
          [casi, "con 70% o más"],
          [cumplidas, "meta cumplida"],
        ].map(([n, l]) => (
          <div key={l as string} className="rounded-xl border border-line bg-surface px-2 py-3 shadow-[var(--shadow)]">
            <div className="num text-[22px] font-bold">{n}</div>
            <div className="text-[11px] text-ink-faint">{l}</div>
          </div>
        ))}
      </div>

      <div className={CARD}>
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              ["mios", `Mis clientes · ${mios.length}`],
              ["equipo", `Del equipo · ${equipo.length}`],
              ["todos", `Todos · ${todas.length}`],
            ] as [Filtro, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFiltro(id);
                setCantidad(POR_PAGINA);
              }}
              className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${filtro === id ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft"}`}
            >
              {label}
            </button>
          ))}
          <input
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              setCantidad(POR_PAGINA);
            }}
            placeholder="Buscar cuenta o nombre"
            aria-label="Buscar cuenta o nombre"
            className="input ml-auto w-full sm:w-56"
          />
        </div>

        {filas.length === 0 ? (
          <p className="text-[13px] text-ink-faint">No hay cuentas para mostrar.</p>
        ) : (
          <div className="flex flex-col gap-3.5">
            {filas.slice(0, cantidad).map(({ c, progreso, meta, fraccion }) => {
              const cli = clientes.get(c.cuenta);
              const cumplida = fraccion >= 1;
              const nombre = cli?.nombre ?? (c.partner_origen ? `${c.partner_origen.split(/\s+/)[0]} · cuenta ${c.cuenta}` : `Cuenta ${c.cuenta}`);
              return (
                <div key={c.cuenta}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
                    <span className="min-w-0 truncate">
                      {cli ? (
                        <Link href={`/dashboard/clientes/${cli.id}`} className="font-semibold hover:text-accent">
                          {nombre}
                        </Link>
                      ) : (
                        <span className="font-semibold">{nombre}</span>
                      )}
                      <span className="ml-1.5 text-ink-faint">
                        {cli ? `${c.cuenta} · ` : "· "}
                        {entero(c.neto_acumulado ?? 0)} depositado
                      </span>
                    </span>
                    <span className="num text-ink-soft">
                      {cumplida ? (
                        <span className="font-semibold text-success">Meta cumplida · en validación</span>
                      ) : (
                        <>
                          {money(progreso)} de US${meta} · faltan {money(meta - progreso)}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-surface-2">
                    <div className="h-2 rounded-full" style={{ width: `${Math.max(3, Math.min(100, fraccion * 100))}%`, background: cumplida ? "var(--success)" : fraccion >= 0.7 ? "var(--accent)" : "var(--warn)" }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {filas.length > cantidad && (
          <button type="button" onClick={() => setCantidad(cantidad + POR_PAGINA)} className="btn-ghost mt-4 text-[12px]">
            Ver más ({filas.length - cantidad})
          </button>
        )}
        <p className="mt-4 text-[12px] text-ink-faint">
          Cuentas únicas con al menos US$100 de neto que todavía no calificaron. El avance es lo que ganaste con esa cuenta según Exness (se actualiza cada hora) y la meta depende de lo depositado: de 100 a 599 → US$15, de 600 a 999 → US$25, desde 1.000 → US$35.
        </p>
      </div>
    </div>
  );
}
