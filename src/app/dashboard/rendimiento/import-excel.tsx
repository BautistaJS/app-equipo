"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import Modal from "@/components/modal";
import { cellGetter, cleanNumericStr, cleanTextStr, detectHeaderRow, toMonthStr } from "@/lib/excel-import";

type ParsedRow = {
  mes: string;
  ingreso_spread: string;
  ingreso_cpa: string;
  gastos: string;
  ahorros: string;
  fondeos_nuevos: string;
  clientes_calificados: string;
  comision: string;
  notas: string;
};

const MATCHERS: Record<string, string[]> = {
  mes: ["mes", "periodo", "período", "month"],
  ingreso_spread: ["ingreso spread", "spread"],
  ingreso_cpa: ["ingreso cpa", "cpa"],
  gastos: ["gastos", "gasto"],
  ahorros: ["ahorros", "ahorro"],
  fondeos_nuevos: ["fondeos nuevos", "fondeos", "nuevos fondeos", "cuentas fondeadas"],
  clientes_calificados: ["clientes calificados", "calificados"],
  comision: ["comision", "comisión", "comision cobrada", "comisión cobrada"],
  notas: ["notas", "nota", "comentario", "observaciones"],
};

const CAMPO_LABEL: Record<string, string> = {
  mes: "Mes",
  ingreso_spread: "Ingreso Spread",
  ingreso_cpa: "Ingreso CPA",
  gastos: "Gastos",
  ahorros: "Ahorros",
  fondeos_nuevos: "Fondeos nuevos",
  clientes_calificados: "Clientes calificados",
  comision: "Comisión",
  notas: "Notas",
};

export default function ImportRendimiento({ userId, onDone }: { userId: string; onDone: () => void }) {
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

      if (!header || !header.detected.mes) {
        setError(
          "No pude reconocer las columnas. Necesito al menos una columna \"Mes\" (formato AAAA-MM, ej. 2025-03).",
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
        const mes = toMonthStr(get("mes"));
        if (!mes) continue;
        parsed.push({
          mes,
          ingreso_spread: cleanNumericStr(get("ingreso_spread")) || "0",
          ingreso_cpa: cleanNumericStr(get("ingreso_cpa")) || "0",
          gastos: cleanNumericStr(get("gastos")) || "0",
          ahorros: cleanNumericStr(get("ahorros")) || "0",
          fondeos_nuevos: cleanNumericStr(get("fondeos_nuevos")) || "0",
          clientes_calificados: cleanNumericStr(get("clientes_calificados")) || "0",
          comision: cleanNumericStr(get("comision")) || "0",
          notas: cleanTextStr(get("notas")),
        });
      }

      if (parsed.length === 0) {
        setError("Encontré las columnas pero ninguna fila tenía un mes válido.");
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
    const payload = rows.map((r) => ({
      owner_id: userId,
      mes: r.mes,
      ingreso_spread: Number(r.ingreso_spread) || 0,
      ingreso_cpa: Number(r.ingreso_cpa) || 0,
      gastos: Number(r.gastos) || 0,
      ahorros: Number(r.ahorros) || 0,
      fondeos_nuevos: Number(r.fondeos_nuevos) || 0,
      clientes_calificados: Number(r.clientes_calificados) || 0,
      comision: Number(r.comision) || 0,
      notas: r.notas || null,
    }));
    // upsert: si ya existía un mes cargado a mano, lo pisa con el importado
    await supabase.from("historico_mensual").upsert(payload, { onConflict: "owner_id,mes" });
    setImporting(false);
    setOpen(false);
    setRows([]);
    onDone();
  }

  return (
    <>
      <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" />
      <button type="button" onClick={() => fileInput.current?.click()} className="btn-ghost">
        Importar histórico desde Excel
      </button>

      <Modal open={open} title="Importar rendimiento mensual histórico" onClose={() => (importing ? null : setOpen(false))}>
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
              {fileName} — encontré <span className="font-semibold text-ink">{rows.length}</span> meses.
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
                Las columnas que no reconocí quedan en 0. Si un mes ya tenía datos en vivo cargados en la
                app (ingresos/gastos registrados día a día), esta importación no los toca — el histórico
                solo se usa cuando no hay datos en vivo para ese mes.
              </p>
            </div>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-2 text-[10.5px] uppercase tracking-wide text-ink-faint">
                    <th className="px-2.5 py-2 text-left font-semibold">Mes</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Spread</th>
                    <th className="px-2.5 py-2 text-left font-semibold">CPA</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Gastos</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Ahorros</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-2.5 py-1.5 font-semibold">{r.mes}</td>
                      <td className="px-2.5 py-1.5">${r.ingreso_spread}</td>
                      <td className="px-2.5 py-1.5">${r.ingreso_cpa}</td>
                      <td className="px-2.5 py-1.5">${r.gastos}</td>
                      <td className="px-2.5 py-1.5">${r.ahorros}</td>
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
                {importing ? "Importando…" : `Importar ${rows.length} meses`}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
