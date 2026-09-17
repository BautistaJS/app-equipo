"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Modal from "@/components/modal";

type Tipo = "spread" | "cpa";
type TipoHint = "auto" | Tipo;
type ParsedRow = { tipo: Tipo; mes: string; moneda: "ARS" | "USD"; monto: string };

const HINT_LABEL: Record<TipoHint, string> = {
  auto: "Detectar automáticamente",
  spread: "Es una captura de Spread",
  cpa: "Es una captura de CPA",
};

export default function ImportIngresosCaptura({
  userId,
  usdRate,
  onDone,
}: {
  userId: string;
  usdRate: number;
  onDone: () => void;
}) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [tipoHint, setTipoHint] = useState<TipoHint>("auto");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  function chooseTipo(hint: TipoHint) {
    setTipoHint(hint);
    setPicking(false);
    fileInput.current?.click();
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setRows([]);
    setOpen(true);
    setLoading(true);

    try {
      const form = new FormData();
      form.append("image", file);
      if (tipoHint !== "auto") form.append("tipo", tipoHint);
      const res = await fetch("/api/parse-ingresos-captura", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No pude leer la captura.");
      } else if (!data.rows || data.rows.length === 0) {
        setError("No reconocí ningún valor en la captura. Probá con otra imagen más clara.");
      } else {
        setRows(data.rows);
      }
    } catch {
      setError("No pude conectarme para leer la captura. Probá de nuevo.");
    } finally {
      setLoading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function confirmImport() {
    if (!rows.length) return;
    setImporting(true);
    const payload = rows.map((r) => {
      const montoOriginal = Number(r.monto);
      const montoArs = r.moneda === "USD" ? montoOriginal * usdRate : montoOriginal;
      return {
        owner_id: userId,
        tipo: r.tipo,
        fecha: r.mes + "-01",
        mes: r.mes,
        moneda: r.moneda,
        monto_original: montoOriginal,
        monto_ars: montoArs,
      };
    });
    await supabase.from("ingresos").insert(payload);
    setImporting(false);
    setOpen(false);
    setRows([]);
    onDone();
  }

  function updateRow(i: number, patch: Partial<ParsedRow>) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  return (
    <>
      <input ref={fileInput} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      <div className="relative">
        <button
          type="button"
          onClick={() => setPicking((v) => !v)}
          className="btn-ghost inline-flex items-center gap-1.5"
        >
          <Camera size={15} /> Importar desde captura
        </button>
        {picking && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setPicking(false)} />
            <div className="absolute right-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-lift)]">
              <p className="border-b border-line bg-surface-2 px-3 py-2 text-[11px] font-semibold text-ink-faint">
                ¿Qué tipo de captura es?
              </p>
              {(["spread", "cpa", "auto"] as TipoHint[]).map((hint) => (
                <button
                  key={hint}
                  type="button"
                  onClick={() => chooseTipo(hint)}
                  className="block w-full px-3 py-2 text-left text-[13px] hover:bg-surface-2"
                >
                  {HINT_LABEL[hint]}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <Modal
        open={open}
        title="Importar desde captura — Spread / CPA"
        onClose={() => (importing ? null : setOpen(false))}
      >
        {loading ? (
          <div className="py-6 text-center text-[13px] text-ink-soft">Leyendo la captura…</div>
        ) : error ? (
          <div>
            <p className="text-[13px]" style={{ color: "var(--danger)" }}>
              {error}
            </p>
            <div className="mt-5 flex justify-end">
              <button onClick={() => setOpen(false)} className="btn-ghost">
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p className="mb-2 text-[13px] text-ink-soft">
              Encontré <span className="font-semibold text-ink">{rows.length}</span> valores. Revisalos y corregí lo
              que haga falta antes de importar.
            </p>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-2 text-[10.5px] uppercase tracking-wide text-ink-faint">
                    <th className="px-2.5 py-2 text-left font-semibold">Tipo</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Mes</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Moneda</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-1.5 py-1">
                        <select
                          value={r.tipo}
                          onChange={(e) => updateRow(i, { tipo: e.target.value as Tipo })}
                          className="w-full rounded border border-line bg-surface px-1.5 py-1 text-[12px] uppercase"
                        >
                          <option value="spread">Spread</option>
                          <option value="cpa">CPA</option>
                        </select>
                      </td>
                      <td className="px-1.5 py-1">
                        <input
                          type="month"
                          value={r.mes}
                          onChange={(e) => updateRow(i, { mes: e.target.value })}
                          className="w-full rounded border border-line bg-surface px-1.5 py-1 text-[12px]"
                        />
                      </td>
                      <td className="px-1.5 py-1">
                        <select
                          value={r.moneda}
                          onChange={(e) => updateRow(i, { moneda: e.target.value as "ARS" | "USD" })}
                          className="w-full rounded border border-line bg-surface px-1.5 py-1 text-[12px]"
                        >
                          <option value="ARS">ARS</option>
                          <option value="USD">USD</option>
                        </select>
                      </td>
                      <td className="px-1.5 py-1">
                        <input
                          type="number"
                          step="0.01"
                          value={r.monto}
                          onChange={(e) => updateRow(i, { monto: e.target.value })}
                          className="w-full rounded border border-line bg-surface px-1.5 py-1 text-[12px] font-semibold"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-ink-faint">
              Los montos en USD se convierten a ARS con la cotización actual (US$1 = ${usdRate}).
            </p>
            <div className="mt-5 flex justify-between">
              <button onClick={() => setOpen(false)} className="btn-ghost" disabled={importing}>
                Cancelar
              </button>
              <button onClick={confirmImport} className="btn-primary" disabled={importing}>
                {importing ? "Importando…" : `Importar ${rows.length} ingresos`}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
