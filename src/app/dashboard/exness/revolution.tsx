"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { leerCorteRevolution, esFalsa, situacion, ORIGEN_EQUIPO, ORIGEN_PROPIO, type RevolutionCuenta } from "@/lib/revolution";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import EmptyState from "@/components/empty-state";

export type EstadoRevolution = { ultima: string | null; cuentas: number | null; corte: string | null; error: string | null };

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const usd = (n: number) => "US$ " + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Corte de Revolution: cuánto vas a ganar, qué cuentas salieron falsas y cómo viene tu red. */
export default function Revolution({
  userId,
  cuentas,
  nombres,
  recargar,
  estado,
  esAdmin,
}: {
  userId: string;
  cuentas: RevolutionCuenta[];
  nombres: Map<string, string>;
  recargar: () => Promise<void>;
  estado: EstadoRevolution | null;
  esAdmin: boolean;
}) {
  const supabase = createClient();
  const notify = useToast();
  const archivo = useRef<HTMLInputElement>(null);
  const [importando, setImportando] = useState(false);
  const [actualizando, setActualizando] = useState(false);

  // El servidor entra a Revolution solo (dos veces por día); esto lo fuerza ahora.
  async function actualizar() {
    setActualizando(true);
    try {
      const res = await fetch("/api/revolution/sync", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) notify(json.error ?? "No se pudo actualizar.", "error");
      else notify(`Listo: ${json.cuentas} cuentas del corte del ${json.corte ? fmtDate(json.corte) : "—"}.`);
    } catch {
      notify("No se pudo actualizar. Revisá tu conexión.", "error");
    }
    await recargar();
    setActualizando(false);
  }

  async function importar(file: File) {
    setImportando(true);
    try {
      const r = leerCorteRevolution(await file.text(), file.name, userId);
      if ("error" in r) {
        notify(r.error, "error");
        return;
      }
      for (let i = 0; i < r.cuentas.length; i += 300) {
        const { error } = await supabase.from("revolution_cuentas").upsert(r.cuentas.slice(i, i + 300), { onConflict: "owner_id,cuenta" });
        if (error) throw new Error(error.message);
      }
      // Lo que no viene en este corte se borra: cada importación reemplaza a la anterior.
      const viejas = cuentas.filter((c) => !r.cuentas.some((n) => n.cuenta === c.cuenta)).map((c) => c.cuenta);
      for (let i = 0; i < viejas.length; i += 100) {
        await supabase.from("revolution_cuentas").delete().eq("owner_id", userId).in("cuenta", viejas.slice(i, i + 100));
      }
      const propias = r.cuentas.filter((c) => c.origen === ORIGEN_PROPIO);
      notify(`Corte importado: ${r.cuentas.length} cuentas (${propias.length} tuyas, ${propias.filter(esFalsa).length} falsas).`);
      await recargar();
    } catch (e) {
      notify(/revolution_cuentas/.test((e as Error).message) ? "Falta correr la migración 073 en Supabase." : "No se pudo importar el archivo.", "error");
    } finally {
      setImportando(false);
      if (archivo.current) archivo.current.value = "";
    }
  }

  const estadoAuto = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-[18px] py-3 text-[13px] shadow-[var(--shadow)]">
      <div className="min-w-0">
        <span className="font-semibold">Se actualiza solo, dos veces por día.</span>{" "}
        <span className="text-ink-faint">
          {estado?.ultima ? `Última vez: ${fmtDateTime(estado.ultima)}.` : "Todavía no corrió."}
        </span>
        {estado?.error && <div className="mt-1 text-[12px] text-danger">Falló la última actualización: {estado.error}</div>}
      </div>
      {esAdmin && (
        <button type="button" onClick={actualizar} disabled={actualizando} className="btn-ghost text-[13px]">
          {actualizando ? "Actualizando… (puede tardar un minuto)" : "Actualizar ahora"}
        </button>
      )}
    </div>
  );

  const importador = (
    <>
      <input ref={archivo} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
      <button type="button" onClick={() => archivo.current?.click()} disabled={importando} className="btn-ghost text-[13px]">
        <Upload size={14} strokeWidth={2.2} /> {importando ? "Importando…" : "Subir CSV a mano"}
      </button>
    </>
  );

  if (cuentas.length === 0) {
    return (
      <>
        {estadoAuto}
        <div className={CARD}>
          <EmptyState
            variant="chart"
            title="Todavía no hay un corte de Revolution"
            subtitle="Apretá “Actualizar ahora” (hace falta cargar el usuario y la contraseña de Revolution en Vercel), o subí a mano el CSV de Comisiones → Descargar detalle CSV."
          >
            <div className="mt-2">{importador}</div>
          </EmptyState>
        </div>
      </>
    );
  }

  const propias = cuentas.filter((c) => c.origen === ORIGEN_PROPIO);
  const equipo = cuentas.filter((c) => c.origen === ORIGEN_EQUIPO);
  const falsas = propias.filter(esFalsa);
  const cuenta = (s: ReturnType<typeof situacion>) => propias.filter((c) => situacion(c) === s).length;
  const cpaMes = propias.reduce((a, c) => a + c.comision_mes, 0);
  const falsasMias = falsas.filter((c) => nombres.has(c.cuenta));

  const porPartner = new Map<string, { cuentas: number; falsas: number; pendientes: number }>();
  for (const c of equipo) {
    const k = c.partner_origen ?? "Sin partner";
    const p = porPartner.get(k) ?? { cuentas: 0, falsas: 0, pendientes: 0 };
    p.cuentas++;
    if (esFalsa(c)) p.falsas++;
    else if (situacion(c) === "pendiente") p.pendientes++;
    porPartner.set(k, p);
  }
  const partners = Array.from(porPartner, ([nombre, v]) => ({ nombre, ...v })).sort((a, b) => b.cuentas - a.cuentas);

  return (
    <div className="flex flex-col gap-4">
      {estadoAuto}
      <div className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold">Tus cuentas en Revolution</h3>
            <p className="text-[12px] text-ink-faint">Corte del {cuentas[0]?.corte ? fmtDate(cuentas[0].corte) : "—"} · sale del CSV de Revolution</p>
          </div>
          {importador}
        </div>
        <div className="mt-3 rounded-lg border border-line bg-surface-2 px-4 py-3">
          <div className="text-[12px] text-ink-faint">CPA calculado del mes</div>
          <div className="num text-[26px] font-bold text-accent">{usd(cpaMes)}</div>
          <div className="text-[12px] text-ink-faint">Lo que paga Revolution por clientes calificados. El spread lo paga Exness (mirá la pestaña Ranking).</div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            [propias.length, "Cuentas tuyas", ""],
            [cuenta("pendiente"), "Pendientes de calificar", ""],
            [cuenta("cpa"), "Con CPA reportado", ""],
            [falsas.length, "Falsas (no se pagan)", falsas.length ? "text-danger" : ""],
          ].map(([n, l, color]) => (
            <div key={l as string} className="rounded-lg border border-line px-3 py-2.5">
              <div className={`num text-[20px] font-bold ${color}`}>{n}</div>
              <div className="text-[11px] text-ink-faint">{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div className={CARD}>
        <h3 className="text-[15px] font-semibold">Cuentas falsas o no únicas</h3>
        <p className="mb-2 text-[12px] text-ink-faint">
          Revolution no las paga (por ejemplo, ya tenían cuenta en Exness o retiraron antes de tiempo).
          {falsasMias.length > 0 ? ` ${falsasMias.length} son de clientes que tenés cargados.` : ""}
        </p>
        {falsas.length === 0 ? (
          <p className="text-[13px] font-semibold text-success">Ninguna cuenta tuya salió falsa ✓</p>
        ) : (
          <div className="max-h-[50vh] overflow-y-auto">
            {[...falsas].sort((a, b) => Number(nombres.has(b.cuenta)) - Number(nombres.has(a.cuenta))).map((c) => (
              <div key={c.cuenta} className="flex flex-wrap items-center gap-x-3 border-t border-line py-2 text-[13px] first:border-t-0">
                <span className="num font-semibold">{c.cuenta}</span>
                <span className="min-w-0 flex-1 truncate text-ink-soft">{nombres.get(c.cuenta) ?? "Sin cargar en Clientes"}</span>
                <span className="text-[12px] text-ink-faint">{c.primer_deposito ? fmtDate(c.primer_deposito) : ""}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {partners.length > 0 && (
        <details className={`group ${CARD}`}>
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] font-semibold">
            <span className="flex-1">Tu equipo ({partners.length} partners)</span>
            <span className="text-[12px] text-accent group-open:hidden">Ver</span>
            <span className="hidden text-[12px] text-accent group-open:inline">Ocultar</span>
          </summary>
          <p className="mb-2 mt-2 text-[12px] text-ink-faint">Cuentas de otros partners de tu red (solo seguimiento: no suman a tu comisión directa).</p>
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 gap-y-1.5 text-[13px]">
            <span className="text-[11px] text-ink-faint">Partner</span>
            <span className="text-right text-[11px] text-ink-faint">Cuentas</span>
            <span className="text-right text-[11px] text-ink-faint">Falsas</span>
            <span className="text-right text-[11px] text-ink-faint">Pendientes</span>
            {partners.map((p) => (
              <div key={p.nombre} className="contents">
                <span className="truncate font-semibold">{p.nombre}</span>
                <span className="num text-right">{p.cuentas}</span>
                <span className={`num text-right ${p.falsas ? "text-danger" : "text-ink-faint"}`}>{p.falsas}</span>
                <span className="num text-right text-ink-soft">{p.pendientes}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
