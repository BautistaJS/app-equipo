"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import Modal from "@/components/modal";
import {
  cellGetter,
  cleanNumericStr,
  cleanTextStr,
  detectHeaderRow,
  normalize,
  toDateStr,
} from "@/lib/excel-import";

type Tipo = "gasto" | "ahorro" | "inversion" | "sueno";

type ParsedRow = {
  tipo: Tipo;
  fecha: string;
  categoria: string;
  descripcion: string;
  monto: string;
  ahorroPct: string;
};

const MATCHERS: Record<string, string[]> = {
  tipo: ["tipo de movimiento", "tipo"],
  fecha: ["fecha", "date"],
  categoria: ["categoria", "categoría", "rubro"],
  descripcion: ["descripcion", "descripción", "detalle", "concepto"],
  ahorroPct: ["de ahorro", "ahorro pct", "pct ahorro", "porcentaje de ahorro", "porcentaje ahorro"],
  monto: ["monto", "importe", "valor"],
};

const CAMPO_LABEL: Record<string, string> = {
  tipo: "Tipo",
  fecha: "Fecha",
  categoria: "Categoría",
  descripcion: "Descripción",
  ahorroPct: "% de ahorro",
  monto: "Monto",
};

function toTipo(v: unknown): Tipo {
  const s = normalize(v);
  if (s.includes("ahorro")) return "ahorro";
  if (s.includes("inversion") || s.includes("inversión")) return "inversion";
  if (s.includes("sueno") || s.includes("sueño") || s.includes("meta")) return "sueno";
  return "gasto";
}

export default function ImportMovimientos({ userId, onDone }: { userId: string; onDone: () => void }) {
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

      if (!header || !header.detected.monto || !header.detected.descripcion) {
        setError(
          "No pude reconocer las columnas. Necesito al menos \"Descripción\" y \"Monto\" (y opcionalmente Tipo, Fecha, Categoría).",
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
        const descripcion = cleanTextStr(get("descripcion"));
        const monto = cleanNumericStr(get("monto"));
        if (!descripcion || !monto) continue;
        const tipo = toTipo(get("tipo"));
        const ahorroPct = cleanNumericStr(get("ahorroPct"));
        parsed.push({
          tipo,
          fecha: toDateStr(get("fecha")),
          categoria: cleanTextStr(get("categoria")),
          descripcion:
            tipo === "ahorro" && ahorroPct && !descripcion.includes("%")
              ? `${descripcion} (${ahorroPct}% ahorro)`
              : descripcion,
          monto,
          ahorroPct,
        });
      }

      if (parsed.length === 0) {
        setError("Encontré las columnas pero ninguna fila tenía descripción y monto juntos.");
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
      tipo: r.tipo,
      fecha: r.fecha || null,
      categoria: r.categoria || null,
      descripcion: r.descripcion,
      monto: Number(r.monto),
    }));
    const chunkSize = 200;
    for (let i = 0; i < payload.length; i += chunkSize) {
      await supabase.from("finanzas").insert(payload.slice(i, i + chunkSize));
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
        Importar movimientos
      </button>

      <Modal open={open} title="Importar gastos / ahorros / inversión / sueños" onClose={() => (importing ? null : setOpen(false))}>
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
              {fileName} — encontré <span className="font-semibold text-ink">{rows.length}</span> movimientos.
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
                Si no venía columna &ldquo;Tipo&rdquo;, todo se importa como Gasto — después lo podés editar.
              </p>
            </div>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-2 text-[10.5px] uppercase tracking-wide text-ink-faint">
                    <th className="px-2.5 py-2 text-left font-semibold">Tipo</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Fecha</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Categoría</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Descripción</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-2.5 py-1.5">{r.tipo}</td>
                      <td className="px-2.5 py-1.5 text-ink-faint">{r.fecha || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.categoria || "—"}</td>
                      <td className="px-2.5 py-1.5 font-semibold">{r.descripcion}</td>
                      <td className="px-2.5 py-1.5">${r.monto}</td>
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
                {importing ? "Importando…" : `Importar ${rows.length} movimientos`}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
