"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import Modal from "@/components/modal";
import {
  cellGetter,
  cleanNumericStr,
  detectHeaderRow,
  normalize,
  toDateStr,
  toMonthStr,
} from "@/lib/excel-import";

type Tipo = "spread" | "cpa";

type ParsedRow = {
  tipo: Tipo;
  fecha: string;
  mes: string;
  moneda: "ARS" | "USD";
  monto: string;
};

const MATCHERS: Record<string, string[]> = {
  tipo: ["tipo de ingreso", "tipo"],
  fecha: ["fecha", "date"],
  mes: ["mes", "month"],
  moneda: ["moneda", "currency"],
  monto: ["monto", "importe", "ingreso", "valor"],
};

const CAMPO_LABEL: Record<string, string> = {
  tipo: "Tipo",
  fecha: "Fecha",
  mes: "Mes",
  moneda: "Moneda",
  monto: "Monto",
};

function toTipo(v: unknown): Tipo {
  return normalize(v).includes("cpa") ? "cpa" : "spread";
}

function toMoneda(v: unknown): "ARS" | "USD" {
  const s = normalize(v);
  return s.includes("usd") || s.includes("dolar") || s.includes("u$s") ? "USD" : "ARS";
}

export default function ImportIngresos({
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
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [detected, setDetected] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
      const header = detectHeaderRow(raw, MATCHERS);

      if (!header || !header.detected.monto || (!header.detected.fecha && !header.detected.mes)) {
        setError(
          "No pude reconocer las columnas. Necesito al menos \"Monto\" y \"Fecha\" (o \"Mes\"), y opcionalmente Tipo y Moneda.",
        );
        setRows([]);
        setDetected({});
        setOpen(true);
        return;
      }

      const parsed: ParsedRow[] = [];
      for (let r = header.headerRowIdx + 1; r < raw.length; r++) {
        const row = raw[r] || [];
        const get = cellGetter(row, header.map);
        const monto = cleanNumericStr(get("monto"));
        if (!monto) continue;
        const fecha = toDateStr(get("fecha"));
        const mes = fecha ? fecha.slice(0, 7) : toMonthStr(get("mes"));
        if (!mes) continue;
        parsed.push({
          tipo: toTipo(get("tipo")),
          fecha: fecha || mes + "-01",
          mes,
          moneda: toMoneda(get("moneda")),
          monto,
        });
      }

      if (parsed.length === 0) {
        setError("Encontré las columnas pero ninguna fila tenía monto y fecha/mes juntos.");
        setRows([]);
      } else {
        setRows(parsed);
        setDetected(header.detected);
      }
      setOpen(true);
    } catch {
      setError("No pude leer ese archivo. ¿Es un .xlsx o .csv válido?");
      setOpen(true);
    } finally {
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
        fecha: r.fecha,
        mes: r.mes,
        moneda: r.moneda,
        monto_original: montoOriginal,
        monto_ars: montoArs,
      };
    });
    const chunkSize = 200;
    for (let i = 0; i < payload.length; i += chunkSize) {
      await supabase.from("ingresos").insert(payload.slice(i, i + chunkSize));
    }
    setImporting(false);
    setOpen(false);
    setRows([]);
    onDone();
  }

  return (
    <>
      <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" />
      <button type="button" onClick={() => fileInput.current?.click()} className="btn-ghost">
        Importar ingresos
      </button>

      <Modal open={open} title="Importar ingresos — spread / CPA" onClose={() => (importing ? null : setOpen(false))}>
        {error ? (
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
              {fileName} — encontré <span className="font-semibold text-ink">{rows.length}</span> ingresos.
            </p>
            <div className="mb-3 rounded-lg border border-line bg-surface-2 p-2.5 text-[11.5px]">
              <div className="mb-1 font-semibold text-ink-soft">Columnas que reconocí:</div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {Object.entries(detected).map(([field, header]) => (
                  <span key={field}>
                    <span className="text-ink-faint">{CAMPO_LABEL[field] ?? field}:</span>{" "}
                    <span className="font-semibold">{header}</span>
                  </span>
                ))}
              </div>
              <p className="mt-1.5 text-ink-faint">
                Si no venía columna &ldquo;Tipo&rdquo;, todo se importa como Spread. Si no venía moneda, se
                asume ARS. Los montos en USD se convierten a ARS con la cotización actual (US$1 = ${usdRate}).
              </p>
            </div>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-2 text-[10.5px] uppercase tracking-wide text-ink-faint">
                    <th className="px-2.5 py-2 text-left font-semibold">Tipo</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Fecha</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Moneda</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-2.5 py-1.5 uppercase">{r.tipo}</td>
                      <td className="px-2.5 py-1.5 text-ink-faint">{r.fecha}</td>
                      <td className="px-2.5 py-1.5">{r.moneda}</td>
                      <td className="px-2.5 py-1.5 font-semibold">{r.monto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > 50 && (
                <p className="p-2 text-center text-[11px] text-ink-faint">y {rows.length - 50} más…</p>
              )}
            </div>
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
