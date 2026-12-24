import { fraseAciertos, reglasPara, type Analisis } from "@/lib/estado-cuenta";

export const usdEntero = (n: number) => (n < 0 ? "-" : "") + "US$" + Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Las cuatro cifras de una revisión y sus avisos sobre datos que faltan. */
export function CifrasCuenta({ a }: { a: Analisis }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        {[
          ["puso de afuera", a.sinPlata ? "—" : usdEntero(a.depositado)],
          ["retiró afuera", a.sinPlata ? "—" : usdEntero(a.retirado)],
          ["resultado operando", usdEntero(a.neto)],
          [`ganadas / perdidas / en cero (de ${a.total})`, `${a.ganadas} / ${a.perdidas} / ${a.enCero ?? 0}`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-lg bg-surface-2 px-2 py-2">
            <div className="num text-[17px] font-bold">{v}</div>
            <div className="text-[11px] text-ink-faint">{l}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-ink-faint">En cero (break even): las que cerraron entre -US$0,50 y +US$0,50.</p>
      <p className="mt-2 text-[13px]">{fraseAciertos(a)}</p>
      {a.sinPlata && (
        <p className="mt-2 text-[12px] text-warn">
          El CSV trae solo las operaciones: no dice cuánto depositó ni cuánto tenía, así que no se mide el riesgo por operación. Para eso pedile el resumen en PDF.
        </p>
      )}
      {a.inicial > 0 && a.desde && (
        <p className="mt-2 text-[12px] text-warn">
          Cuando empieza este resumen (primera operación: {new Date(a.desde).toLocaleDateString("es-AR", { timeZone: "UTC" })}) ya había {usdEntero(a.inicial)} en la cuenta, así que esa carga no figura
          acá. Para verla, descargá el resumen desde que abrió la cuenta.
        </p>
      )}
    </>
  );
}

export function ErroresCuenta({ a }: { a: Analisis }) {
  return (
    <>
      {a.hallazgos.length === 0 ? (
        <p className="text-[13px] text-ink-faint">No encontré errores de manejo claros.</p>
      ) : (
        <ol className="list-decimal space-y-2 pl-5">
          {a.hallazgos.map((h) => (
            <li key={h.titulo} className="text-[13px]">
              <b>{h.titulo}.</b> <span className="text-ink-soft">{h.detalle}</span>
            </li>
          ))}
        </ol>
      )}
      {a.hallazgos.length > 0 && (
        <p className="mt-3 text-[12px] text-ink-faint">
          Reglas para esta persona: {reglasPara(a.hallazgos.map((h) => h.clave), a).join("; ")}. El resumen muestra el stop con el que se cerró cada operación, no si lo movió antes.
        </p>
      )}
    </>
  );
}
