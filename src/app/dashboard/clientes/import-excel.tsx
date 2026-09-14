"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import { commissionForFondeo } from "@/lib/utils";
import Modal from "@/components/modal";

type ParsedRow = {
  nombre: string;
  telefono: string;
  fecha: string;
  fondeo: string;
  cuenta: string;
  comision: string;
  calificado: boolean;
};

// Encabezados que reconocemos, sin acentos y en minúscula. La planilla real
// puede traer "Nombre" y "Apellido" separados, o "Teléfono"/"Telefono", etc.
const HEADER_MATCHERS: Record<string, string[]> = {
  nombre: ["nombre"],
  apellido: ["apellido"],
  telefono: ["telefono", "tel"],
  fecha: ["fecha"],
  fondeo: ["fondeo"],
  cuenta: ["cuenta", "numero de cuenta", "n de cuenta"],
  comision: ["comision"],
  calificado: ["califico", "calificado", "califica"],
};

function normalize(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

function matchColumn(header: string): string | null {
  const h = normalize(header);
  if (!h) return null;
  for (const [field, keywords] of Object.entries(HEADER_MATCHERS)) {
    if (keywords.some((k) => h.includes(k))) return field;
  }
  return null;
}

function toYesNo(v: unknown): boolean {
  const s = normalize(v);
  return s === "si" || s === "sí" || s === "yes" || s === "x" || s === "1" || s === "true";
}

function toDateStr(v: unknown): string {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  return "";
}

function parseSheet(rows: unknown[][]): ParsedRow[] {
  // La fila de encabezados no siempre es la primera (a veces hay una fila
  // vacía o un título arriba) — buscamos entre las primeras filas la que
  // más columnas conocidas reconozca.
  let headerRowIdx = -1;
  let bestScore = 0;
  let bestMap: Record<number, string> = {};

  for (let r = 0; r < Math.min(rows.length, 8); r++) {
    const map: Record<number, string> = {};
    let score = 0;
    (rows[r] || []).forEach((cell, c) => {
      const field = matchColumn(String(cell ?? ""));
      if (field) {
        map[c] = field;
        score++;
      }
    });
    if (score > bestScore) {
      bestScore = score;
      bestMap = map;
      headerRowIdx = r;
    }
  }

  if (headerRowIdx === -1 || bestScore === 0) return [];

  const out: ParsedRow[] = [];
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const get = (field: string) => {
      const idx = Object.entries(bestMap).find(([, f]) => f === field)?.[0];
      return idx != null ? row[Number(idx)] : undefined;
    };

    const nombre = normalize(get("nombre")) ? String(get("nombre")).trim() : "";
    const apellido = normalize(get("apellido")) ? String(get("apellido")).trim() : "";
    const nombreCompleto = [nombre, apellido].filter(Boolean).join(" ");
    if (!nombreCompleto) continue;

    out.push({
      nombre: nombreCompleto,
      telefono: get("telefono") != null ? String(get("telefono")).trim() : "",
      fecha: toDateStr(get("fecha")),
      fondeo: get("fondeo") != null ? String(get("fondeo")).trim() : "",
      cuenta: get("cuenta") != null ? String(get("cuenta")).trim() : "",
      comision: get("comision") != null ? String(get("comision")).trim() : "",
      calificado: toYesNo(get("calificado")),
    });
  }
  return out;
}

export default function ImportExcel({ userId, onDone }: { userId: string; onDone: () => void }) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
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
      const parsed = parseSheet(raw);

      if (parsed.length === 0) {
        setError(
          "No pude reconocer las columnas. Necesito que el archivo tenga al menos una columna llamada algo como \"Nombre\", \"Teléfono\", \"Fondeo\" o \"Cuenta\".",
        );
        setRows([]);
      } else {
        setRows(parsed);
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
      nombre: r.nombre,
      telefono: r.telefono || null,
      fecha: r.fecha || null,
      fondeo: r.fondeo || null,
      cuenta: r.cuenta || null,
      comision: r.comision ? Number(r.comision) || null : r.calificado ? commissionForFondeo(r.fondeo) : null,
      calificado: r.calificado,
      mes_calificacion: null, // se carga a mano después, para no inventar el mes
    }));

    const chunkSize = 200;
    for (let i = 0; i < payload.length; i += chunkSize) {
      await supabase.from("clientes").insert(payload.slice(i, i + chunkSize));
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
        Importar desde Excel
      </button>

      <Modal open={open} title="Importar clientes desde Excel" onClose={() => (importing ? null : setOpen(false))}>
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
            <p className="mb-3 text-[13px] text-ink-soft">
              {fileName} — encontré <span className="font-semibold text-ink">{rows.length}</span> clientes.
              Revisá que se vea bien antes de importar. El estado &ldquo;Calificado&rdquo; que traiga el
              Excel se copia tal cual, pero el mes de calificación lo vas a tener que marcar vos después
              (para que la comisión cuente en el mes correcto).
            </p>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-2 text-[10.5px] uppercase tracking-wide text-ink-faint">
                    <th className="px-2.5 py-2 text-left font-semibold">Nombre</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Teléfono</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Fondeo</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Cuenta</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Calif.</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-2.5 py-1.5 font-semibold">{r.nombre}</td>
                      <td className="px-2.5 py-1.5 text-ink-faint">{r.telefono || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.fondeo || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.cuenta || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.calificado ? "Sí" : "No"}</td>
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
                {importing ? "Importando…" : `Importar ${rows.length} clientes`}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
