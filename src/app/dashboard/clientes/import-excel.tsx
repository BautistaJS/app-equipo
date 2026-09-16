"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import { commissionForFondeo } from "@/lib/utils";
import Modal from "@/components/modal";

type ParsedRow = {
  nombre: string;
  telefono: string;
  email: string;
  fecha: string;
  fondeo: string;
  cuenta: string;
  comision: string;
  calificado: boolean;
  mesCalificacion: string | null;
};

const CAMPO_LABEL: Record<string, string> = {
  nombre: "Nombre",
  apellido: "Apellido",
  telefono: "Teléfono",
  email: "Email",
  fecha: "Fecha",
  fondeo: "Fondeo",
  cuenta: "N° de cuenta",
  comision: "Comisión",
  mes_calificado: "Mes de calificado",
  calificado: "Calificado",
};

// Encabezados que reconocemos, sin acentos y en minúscula. La planilla real
// puede traer "Nombre" y "Apellido" separados, o "Teléfono"/"Telefono", etc.
// El orden importa: se evalúa de arriba hacia abajo y gana el primer campo
// que matchee, así que las frases más específicas van antes que las genéricas
// para no confundir, p. ej., "monto comisión" con "fondeo".
const HEADER_MATCHERS: Record<string, string[]> = {
  nombre: ["nombre completo", "nombre y apellido", "first name", "nombre"],
  apellido: ["apellido", "last name"],
  telefono: [
    "telefono",
    "teléfono",
    "whatsapp",
    "whats app",
    "wsp",
    "celular",
    "movil",
    "móvil",
    "phone",
    "tel",
  ],
  email: ["correo electronico", "correo electrónico", "email", "correo", "e-mail", "mail"],
  fecha: ["fecha de registro", "fecha de alta", "fecha", "date"],
  fondeo: [
    "monto fondeado",
    "monto de fondeo",
    "monto fondeo",
    "fondeo inicial",
    "fondeado",
    "fondeo",
    "deposito",
    "depósito",
    "funding",
  ],
  cuenta: ["numero de cuenta", "número de cuenta", "n de cuenta", "nro de cuenta", "cuenta", "account", "mt5", "mt4", "login"],
  comision: ["comision", "comisión", "commission"],
  mes_calificado: [
    "mes de calificado",
    "mes calificado",
    "mes de calificacion",
    "mes de calificación",
    "mes calificacion",
    "mes calificación",
  ],
  calificado: ["califico", "califica", "calificado", "qualified", "estado"],
};

function normalize(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[$%#()]/g, " ")
    .replace(/\s+/g, " ")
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
  return s === "si" || s === "sí" || s === "yes" || s === "x" || s === "1" || s === "true" || s === "calificado";
}

const MESES: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

/** Un mes sin año (como en la columna "Mes de calificado") se asume del año
 * actual, salvo que sea un mes posterior al actual — ahí asumimos que es
 * del año pasado (si estamos en septiembre y dice "Diciembre", es más
 * lógico que sea diciembre pasado que uno futuro que todavía no pasó). */
function smartYearForMonth(monthNum: number): number {
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  return monthNum > curMonth ? curYear - 1 : curYear;
}

/** "Julio" → calificado en 2026-07 · "Pendiente" → sin calificar · "Inactivo"
 * → calificado sin mes (no cuenta para la comisión de ningún mes en particular). */
function parseMesCalificado(v: unknown): { calificado: boolean; mesCalificacion: string | null } {
  const s = normalize(v);
  if (!s || s === "pendiente") return { calificado: false, mesCalificacion: null };
  if (s === "inactivo") return { calificado: true, mesCalificacion: null };
  const monthNum = MESES[s];
  if (monthNum) {
    return { calificado: true, mesCalificacion: `${smartYearForMonth(monthNum)}-${String(monthNum).padStart(2, "0")}` };
  }
  return { calificado: toYesNo(v), mesCalificacion: null };
}

function toDateStr(v: unknown): string {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  // aaaa-mm-dd / aaaa/mm/dd (ISO, texto plano)
  const iso = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (iso) {
    const [, y, mo, d] = iso;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // dd/mm/yyyy o dd-mm-yyyy, formato común en planillas argentinas
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m) {
    const [, d, mo, y] = m;
    const year = y.length === 2 ? "20" + y : y;
    return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return "";
}

function cleanNumericStr(v: unknown): string {
  if (v == null || v === "") return "";
  if (typeof v === "number") return String(v);
  // saca símbolos de moneda y separador de miles, deja el punto decimal
  const s = String(v).trim().replace(/[^\d.,-]/g, "");
  if (!s) return "";
  const normalized = s.includes(",") && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, "");
  const n = Number(normalized);
  return isNaN(n) ? s : String(n);
}

function cleanTextStr(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

type ParseResult = {
  rows: ParsedRow[];
  detected: Record<string, string>; // campo -> encabezado original detectado
  missing: string[]; // campos clave que no se encontraron
};

function parseSheet(rows: unknown[][]): ParseResult {
  // La fila de encabezados no siempre es la primera (a veces hay una fila
  // vacía o un título arriba) — buscamos entre las primeras filas la que
  // más columnas conocidas reconozca.
  let headerRowIdx = -1;
  let bestScore = 0;
  let bestMap: Record<number, string> = {};

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const map: Record<number, string> = {};
    let score = 0;
    (rows[r] || []).forEach((cell, c) => {
      const field = matchColumn(String(cell ?? ""));
      if (field && map[c] === undefined && !Object.values(map).includes(field)) {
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

  if (headerRowIdx === -1 || bestScore === 0) {
    return { rows: [], detected: {}, missing: Object.keys(CAMPO_LABEL) };
  }

  const headerRow = rows[headerRowIdx] || [];
  const detected: Record<string, string> = {};
  for (const [colIdx, field] of Object.entries(bestMap)) {
    detected[field] = cleanTextStr(headerRow[Number(colIdx)]) || `columna ${Number(colIdx) + 1}`;
  }
  const missing = ["nombre", "telefono", "fondeo"].filter((f) => detected[f] === undefined);

  const out: ParsedRow[] = [];
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const get = (field: string) => {
      const idx = Object.entries(bestMap).find(([, f]) => f === field)?.[0];
      return idx != null ? row[Number(idx)] : undefined;
    };

    const nombre = cleanTextStr(get("nombre"));
    const apellido = cleanTextStr(get("apellido"));
    const nombreCompleto = [nombre, apellido].filter(Boolean).join(" ");
    if (!nombreCompleto) continue;

    const mesCalRaw = get("mes_calificado");
    const { calificado, mesCalificacion } =
      mesCalRaw !== undefined ? parseMesCalificado(mesCalRaw) : { calificado: toYesNo(get("calificado")), mesCalificacion: null };

    out.push({
      nombre: nombreCompleto,
      telefono: cleanTextStr(get("telefono")),
      email: cleanTextStr(get("email")).toLowerCase(),
      fecha: toDateStr(get("fecha")),
      fondeo: cleanNumericStr(get("fondeo")),
      cuenta: cleanTextStr(get("cuenta")),
      comision: cleanNumericStr(get("comision")),
      calificado,
      mesCalificacion,
    });
  }
  return { rows: out, detected, missing };
}

export default function ImportExcel({ userId, onDone }: { userId: string; onDone: () => void }) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [sheetCounts, setSheetCounts] = useState<Record<string, number>>({});
  const [selectedSheet, setSelectedSheet] = useState("");
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [detected, setDetected] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  function loadSheet(wb: XLSX.WorkBook, sheetName: string) {
    const sheet = wb.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
    const { rows: parsed, detected: det } = parseSheet(raw);
    if (parsed.length === 0) {
      setError(
        "No pude reconocer las columnas en esta hoja. Necesito que tenga al menos una columna llamada algo como \"Nombre\", \"Teléfono\", \"Fondeo\" o \"Cuenta\".",
      );
      setRows([]);
      setDetected({});
    } else {
      setError(null);
      setRows(parsed);
      setDetected(det);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", cellDates: true });
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);

      // Si hay varias hojas, contamos cuántos clientes reconoce en cada una
      // para sugerir por defecto la que más datos tiene.
      const counts: Record<string, number> = {};
      let bestSheet = wb.SheetNames[0];
      let bestCount = -1;
      for (const name of wb.SheetNames) {
        const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: "" });
        const count = parseSheet(raw).rows.length;
        counts[name] = count;
        if (count > bestCount) {
          bestCount = count;
          bestSheet = name;
        }
      }
      setSheetCounts(counts);
      setSelectedSheet(bestSheet);
      loadSheet(wb, bestSheet);
      setOpen(true);
    } catch {
      setError("No pude leer ese archivo. ¿Es un .xlsx o .csv válido?");
      setOpen(true);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function handleSheetChange(name: string) {
    setSelectedSheet(name);
    if (workbook) loadSheet(workbook, name);
  }

  async function confirmImport() {
    if (!rows.length) return;
    setImporting(true);

    const payload = rows.map((r) => ({
      owner_id: userId,
      nombre: r.nombre,
      telefono: r.telefono || null,
      email: r.email || null,
      fecha: r.fecha || null,
      fondeo: r.fondeo || null,
      cuenta: r.cuenta || null,
      comision: r.comision ? Number(r.comision) || null : r.calificado ? commissionForFondeo(r.fondeo) : null,
      calificado: r.calificado,
      mes_calificacion: r.mesCalificacion,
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

  const camposFaltantes = ["nombre", "telefono", "fondeo", "cuenta"].filter((f) => !detected[f]);

  return (
    <>
      <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" />
      <button type="button" onClick={() => fileInput.current?.click()} className="btn-ghost">
        Importar desde Excel
      </button>

      <Modal open={open} title="Importar clientes desde Excel" onClose={() => (importing ? null : setOpen(false))}>
        {error ? (
          <div>
            {sheetNames.length > 1 && (
              <div className="mb-3">
                <label className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">
                  Hoja del archivo
                </label>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="input"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name} ({sheetCounts[name] ?? 0} clientes)
                    </option>
                  ))}
                </select>
              </div>
            )}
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
              {fileName} — encontré <span className="font-semibold text-ink">{rows.length}</span> clientes.
            </p>

            {sheetNames.length > 1 && (
              <div className="mb-3">
                <label className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">
                  Hoja del archivo
                </label>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="input"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name} ({sheetCounts[name] ?? 0} clientes)
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11.5px] text-ink-faint">
                  Este archivo tiene {sheetNames.length} hojas — elegí cuál importar. Si tenés clientes
                  repartidos en varias (por mes, por ejemplo), importá una, después volvé a abrir el mismo
                  archivo y elegí la siguiente.
                </p>
              </div>
            )}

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
              {camposFaltantes.length > 0 && (
                <div className="mt-1.5" style={{ color: "var(--warn)" }}>
                  No encontré columna para: {camposFaltantes.map((f) => CAMPO_LABEL[f]).join(", ")}. Si tu
                  planilla las tiene con otro nombre, avisame cómo se llaman para reconocerlas.
                </div>
              )}
            </div>

            <p className="mb-3 text-[13px] text-ink-soft">
              Revisá que se vea bien antes de importar.{" "}
              {detected.mes_calificado
                ? "El mes de calificación se calculó a partir de la columna \"Mes de calificado\" — si dice un mes posterior al actual, asumimos que es del año pasado."
                : "El estado \"Calificado\" que traiga el Excel se copia tal cual, pero el mes de calificación lo vas a tener que marcar vos después (para que la comisión cuente en el mes correcto)."}
            </p>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-2 text-[10.5px] uppercase tracking-wide text-ink-faint">
                    <th className="px-2.5 py-2 text-left font-semibold">Nombre</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Teléfono</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Email</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Fondeo</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Cuenta</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Calif.</th>
                    <th className="px-2.5 py-2 text-left font-semibold">Mes calif.</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-2.5 py-1.5 font-semibold">{r.nombre}</td>
                      <td className="px-2.5 py-1.5 text-ink-faint">{r.telefono || "—"}</td>
                      <td className="px-2.5 py-1.5 text-ink-faint">{r.email || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.fondeo || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.cuenta || "—"}</td>
                      <td className="px-2.5 py-1.5">{r.calificado ? "Sí" : "No"}</td>
                      <td className="px-2.5 py-1.5 text-ink-faint">{r.mesCalificacion || "—"}</td>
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
