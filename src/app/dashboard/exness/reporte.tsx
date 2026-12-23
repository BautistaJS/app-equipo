"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { RevolutionCuenta } from "@/lib/revolution";
import { calidadPorPartner, calificadas, depositantes, embudo, mesAnterior, registrados, type CalidadPartner, type Cohorte, type ReporteDatos } from "@/lib/reportes";
import { fmtDate, monthLabel, todayLocalISO } from "@/lib/utils";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const usd = (n: number) => "US$" + n.toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Flecha contra el mes anterior. `menosEsMejor` para lo que conviene que baje (falsas, quemadas). */
function Cambio({ ahora, antes, menosEsMejor, plata }: { ahora: number; antes: number | null; menosEsMejor?: boolean; plata?: boolean }) {
  if (antes === null) return <span className="text-[12px] text-ink-faint">sin dato anterior</span>;
  const dif = Math.round(ahora - antes);
  const fmt = (n: number) => (plata ? usd(n) : n.toLocaleString("es-AR"));
  if (dif === 0) return <span className="text-[12px] text-ink-faint">igual que antes ({fmt(antes)})</span>;
  const bien = menosEsMejor ? dif < 0 : dif > 0;
  return (
    <span className={`text-[12px] font-semibold ${bien ? "text-accent" : "text-danger"}`}>
      {dif > 0 ? "▲" : "▼"} {fmt(Math.abs(dif))} <span className="font-normal text-ink-faint">(antes {fmt(antes)})</span>
    </span>
  );
}

function Dato({ titulo, valor, children }: { titulo: string; valor: string | number; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3 shadow-[var(--shadow)]">
      <div className="text-[11px] text-ink-faint">{titulo}</div>
      <div className="num text-[22px] font-bold">{valor}</div>
      <div>{children}</div>
    </div>
  );
}

function Resumen({ datos, cuentas }: { datos: ReporteDatos; cuentas: RevolutionCuenta[] }) {
  const [cohorte, setCohorte] = useState<Cohorte>("90");
  const hoy = todayLocalISO();
  const mes = hoy.slice(0, 7);
  const antes = mesAnterior(mes);
  const dia = Number(hoy.slice(8, 10));
  const [y, m] = mes.split("-").map(Number);
  const diasDelMes = new Date(y, m, 0).getDate();

  const spread = datos.spread.find((s) => s.mes === mes);
  const spreadAntes = datos.spread.find((s) => s.mes === antes);
  const ritmo = spread ? (Number(spread.usd) / dia) * diasDelMes : 0;

  // Los depósitos salen de Revolution, que llega atrasado: se compara hasta la fecha del corte, no hasta hoy.
  const corte = cuentas.find((c) => c.corte)?.corte ?? null;
  const diaCorte = corte?.startsWith(mes) ? Number(corte.slice(8, 10)) : null;
  const dep = diaCorte ? depositantes(cuentas, mes, diaCorte) : null;
  const depAntes = diaCorte ? depositantes(cuentas, antes, diaCorte) : null;

  const cpa = datos.cpa[mes] ?? (corte?.startsWith(mes) ? cuentas.reduce((a, c) => a + Number(c.comision_mes), 0) : null);
  const quemadas = datos.quemadas[mes] ?? null;
  const e = embudo(datos, cohorte, hoy);
  const pasos = [
    { nombre: "Se registraron", n: e.registrados, de: null as number | null },
    { nombre: "Depositaron", n: e.depositaron, de: e.registrados },
    { nombre: "Operaron", n: e.operaron, de: e.depositaron },
    { nombre: "De los que operaron: calificaron", n: e.calificaron, de: e.operaron },
    { nombre: "De los que operaron: siguen activos (30 días)", n: e.activos, de: e.operaron },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-[15px] font-semibold first-letter:uppercase">{monthLabel(mes)}</h3>
        <p className="mb-2 text-[12px] text-ink-faint">Contra {monthLabel(antes)}. Los conteos se comparan hasta el mismo día del mes.</p>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Dato titulo="Spread de Exness" valor={usd(Number(spread?.usd ?? 0))}>
            <span className="text-[12px] text-ink-faint">
              a este ritmo cerrás en {usd(ritmo)}
              <br />
            </span>
            <Cambio ahora={ritmo} antes={spreadAntes ? Number(spreadAntes.usd) : null} plata />
          </Dato>
          <Dato titulo="Lotes operados" valor={Math.round(Number(spread?.lotes ?? 0)).toLocaleString("es-AR")}>
            <span className="text-[12px] text-ink-faint">
              {spread?.clientes ?? 0} clientes dieron spread{spreadAntes ? ` (antes, mes completo: ${spreadAntes.clientes})` : ""}
            </span>
          </Dato>
          <Dato titulo="Registrados" valor={registrados(datos, mes, dia)}>
            <Cambio ahora={registrados(datos, mes, dia)} antes={registrados(datos, antes, dia)} />
          </Dato>
          <Dato titulo={`Primeros depósitos${corte && diaCorte ? ` al ${fmtDate(corte)}` : ""}`} valor={dep ? dep.validos : "—"}>
            {dep && depAntes ? <Cambio ahora={dep.validos} antes={depAntes.validos} /> : <span className="text-[12px] text-ink-faint">todavía no hay corte de este mes</span>}
          </Dato>
          <Dato titulo="Cuentas falsas nuevas" valor={dep ? dep.falsas : "—"}>
            {dep && depAntes ? <Cambio ahora={dep.falsas} antes={depAntes.falsas} menosEsMejor /> : <span className="text-[12px] text-ink-faint">—</span>}
          </Dato>
          <Dato titulo="Calificadas (CPA)" valor={calificadas(cuentas, mes)}>
            <span className="text-[12px] text-ink-faint">{monthLabel(antes)}: {calificadas(cuentas, antes)}</span>
          </Dato>
          <Dato titulo="CPA calculado" valor={cpa === null ? "—" : usd(Number(cpa))}>
            <Cambio ahora={Number(cpa ?? 0)} antes={datos.cpa[antes] != null ? Number(datos.cpa[antes]) : null} plata />
          </Dato>
          <Dato titulo="Cuentas quemadas" valor={quemadas ?? "—"}>
            <Cambio ahora={quemadas ?? 0} antes={datos.quemadas[antes] ?? null} menosEsMejor />
          </Dato>
        </div>
        <p className="mt-2 text-[12px] text-ink-faint">
          Avisos de “dejó de operar” este mes: {datos.dejaron[mes] ?? 0} (el mes pasado: {datos.dejaron[antes] ?? 0}). Quemadas y CPA se empiezan a guardar ahora: la comparación aparece cuando cierre el primer mes.
        </p>
      </div>

      <div className={CARD}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold">Embudo</h3>
          <select value={cohorte} onChange={(ev) => setCohorte(ev.target.value as Cohorte)} className="input w-auto" aria-label="Qué clientes mirar">
            <option value="actual">Registrados este mes</option>
            <option value="anterior">Registrados el mes pasado</option>
            <option value="90">Registrados en 90 días</option>
          </select>
        </div>
        <div className="flex flex-col gap-2.5">
          {pasos.map((p) => (
            <div key={p.nombre}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
                <span>{p.nombre}</span>
                <span className="num flex-none text-ink-soft">
                  <b className="text-ink">{p.n}</b>
                  {p.de !== null && ` · ${p.de ? Math.round((p.n / p.de) * 100) : 0}% del paso anterior`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-2">
                <div className="h-2 rounded-full" style={{ width: `${e.registrados ? (p.n / e.registrados) * 100 : 0}%`, background: "var(--accent)" }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-ink-faint">Los clientes más nuevos todavía no tuvieron tiempo de calificar: para medir calificación mirá el mes pasado o 90 días.</p>
      </div>
    </div>
  );
}

const ORDENES: [keyof CalidadPartner, string][] = [
  ["spreadMes", "Más spread del mes"],
  ["spreadPorCliente", "Más spread por cliente"],
  ["pctCalificadas", "Más calificados"],
  ["pctFalsas", "Más falsas"],
  ["pctQuemadas", "Más quemadas"],
];

function Partners({ datos, cuentas, miNombre }: { datos: ReporteDatos; cuentas: RevolutionCuenta[]; miNombre: string }) {
  const [orden, setOrden] = useState<keyof CalidadPartner>("spreadMes");
  const corte = cuentas.find((c) => c.corte)?.corte ?? null;
  const mes = (corte ?? todayLocalISO()).slice(0, 7);
  const filas = calidadPorPartner(cuentas, datos.saldos, miNombre, mes).sort((a, b) => Number(b[orden] ?? -1) - Number(a[orden] ?? -1));
  const ver = (n: number | null) => (n === null ? "—" : `${n}%`);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Calidad por partner</h3>
        <select value={orden} onChange={(e) => setOrden(e.target.value as keyof CalidadPartner)} className="input w-auto" aria-label="Ordenar partners">
          {ORDENES.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {filas.map((f) => (
        <div key={f.partner} className={CARD}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[15px] font-semibold">{f.partner}</span>
            <span className="text-[12px] text-ink-faint">
              {f.cuentas} cuentas · {f.nuevas} nuevas en {monthLabel(mes)} · spread del mes {usd(f.spreadMes)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
            {[
              ["spread por cliente", usd(f.spreadPorCliente)],
              ["calificaron", ver(f.pctCalificadas)],
              ["operaron este mes", ver(f.pctOperan)],
              [`falsas (${f.falsas})`, ver(f.pctFalsas)],
              [`quemadas (de ${f.conSaldo})`, ver(f.pctQuemadas)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-lg bg-surface-2 px-2 py-2">
                <div className="num text-[17px] font-bold">{v}</div>
                <div className="text-[11px] text-ink-faint">{l}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[12px] text-ink-faint">
        Según el corte de Revolution{corte ? ` del ${fmtDate(corte)}` : ""}. Quemadas: de las que depositaron US$100 o más y Exness muestra el saldo, cuántas tienen de 0 a 10. Con pocas cuentas, un porcentaje dice poco.
      </p>
    </div>
  );
}

/** Seguimiento: cómo viene el mes contra el anterior y qué partner trae mejores clientes. */
export default function Reporte({ cuentas, miNombre }: { cuentas: RevolutionCuenta[]; miNombre: string }) {
  const supabase = createClient();
  const [datos, setDatos] = useState<ReporteDatos | null>(null);
  const [error, setError] = useState(false);
  const [vista, setVista] = useState<"mes" | "partners">("mes");

  useEffect(() => {
    supabase.rpc("reporte_datos").then(({ data, error }) => {
      if (error || !data) setError(true);
      else setDatos(data as ReporteDatos);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <div className={`${CARD} text-[13px] text-warn`}>Falta activar los reportes en la base de datos (migración 086).</div>;
  if (!datos) return <div className={`${CARD} text-[13px] text-ink-faint`}>Cargando…</div>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-4">
        {(
          [
            ["mes", "Resumen del mes"],
            ["partners", "Por partner"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setVista(id)} className={`border-b-2 pb-1 text-[13px] font-semibold ${vista === id ? "border-accent text-accent" : "border-transparent text-ink-soft"}`}>
            {label}
          </button>
        ))}
      </div>
      {vista === "mes" ? <Resumen datos={datos} cuentas={cuentas} /> : <Partners datos={datos} cuentas={cuentas} miNombre={miNombre} />}
    </div>
  );
}
