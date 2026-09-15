"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import { commissionForFondeo } from "@/lib/utils";
import Modal from "@/components/modal";
import {
  cellGetter,
  cleanNumericStr,
  cleanTextStr,
  detectHeaderRow,
  normalize,
  toDateStr,
  toMonthStr,
} from "@/lib/excel-import";

// Lee el backup de 5 hojas que exporta "Colchón y Cartera" (Clientes
// calificados, Clientes sin calificar, Finanzas, Ingresos Spread, Ingresos
// CPA) e importa todo de una sola vez, respetando lo que ya se guardó en
// cada hoja (a diferencia del import de Clientes suelto, acá SÍ se
// conserva el mes de calificación real, porque viene de una fuente
// confiable — la propia app anterior — y no de una suposición).

type ClienteRow = {
  nombre: string;
  telefono: string;
  email: string;
  fecha: string;
  fondeo: string;
  cuenta: string;
  comision: string;
  mes: string;
  calificado: boolean;
};

type FinanzaRow = {
  tipo: "gasto" | "ahorro" | "inversion" | "sueno";
  fecha: string;
  categoria: string;
  descripcion: string;
  monto: string;
};

type IngresoRow = {
  tipo: "spread" | "cpa";
  fecha: string;
  mes: string;
  moneda: "ARS" | "USD";
  montoOriginal: string;
  montoArs: string;
  ahorroPct: string;
  ahorroMonto: string;
};

type Resultado = {
  clientes: ClienteRow[];
  finanzas: FinanzaRow[];
  ingresos: IngresoRow[];
  hojasReconocidas: string[];
  hojasIgnoradas: string[];
};

const CLIENTE_MATCHERS: Record<string, string[]> = {
  nombre: ["nombre completo", "nombre y apellido", "nombre"],
  apellido: ["apellido"],
  telefono: ["telefono", "teléfono", "whatsapp", "celular", "movil", "móvil", "tel"],
  email: ["correo electronico", "correo electrónico", "email", "correo", "e-mail", "mail"],
  fecha: ["fecha"],
  fondeo: ["fondeo", "fondeado", "deposito", "depósito"],
  cuenta: ["numero de cuenta", "número de cuenta", "n de cuenta", "cuenta", "mt5", "mt4", "login"],
  comision: ["comision", "comisión"],
  mes: ["mes de calificacion", "mes de calificación", "mes calificacion", "mes calificación", "mes"],
};

const FINANZA_MATCHERS: Record<string, string[]> = {
  fecha: ["fecha"],
  tipo: ["tipo"],
  categoria: ["categoria", "categoría"],
  descripcion: ["descripcion", "descripción"],
  monto: ["monto"],
};

const INGRESO_MATCHERS: Record<string, string[]> = {
  fecha: ["fecha"],
  mes: ["mes"],
  moneda: ["moneda"],
  ahorroPct: ["de ahorro", "ahorro pct", "pct ahorro", "porcentaje de ahorro", "porcentaje ahorro"],
  ahorroMonto: ["ahorro"],
  montoArs: ["monto en ars", "monto ars", "en ars"],
  montoOriginal: ["monto original", "monto"],
};

function clasificarHoja(nombre: string): "calificados" | "sin_calificar" | "finanzas" | "spread" | "cpa" | null {
  const n = normalize(nombre);
  if (n.includes("sin calificar")) return "sin_calificar";
  if (n.includes("calificad")) return "calificados";
  if (n.includes("spread")) return "spread";
  if (n.includes("cpa")) return "cpa";
  if (n.includes("finanza")) return "finanzas";
  return null;
}

function toTipoFinanza(v: unknown): "gasto" | "ahorro" | "inversion" | "sueno" {
  const s = normalize(v);
  if (s.includes("ahorro")) return "ahorro";
  if (s.includes("inversion") || s.includes("inversión")) return "inversion";
  if (s.includes("sueno") || s.includes("sueño") || s.includes("meta")) return "sueno";
  return "gasto";
}

function toMoneda(v: unknown): "ARS" | "USD" {
  const s = normalize(v);
  return s.includes("usd") || s.includes("dolar") || s.includes("u$s") ? "USD" : "ARS";
}

function parseClientes(rows: unknown[][], calificado: boolean): ClienteRow[] {
  const header = detectHeaderRow(rows, CLIENTE_MATCHERS);
  if (!header) return [];
  const out: ClienteRow[] = [];
  for (let r = header.headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const get = cellGetter(row, header.map);
    const nombre = cleanTextStr(get("nombre"));
    const apellido = cleanTextStr(get("apellido"));
    const nombreCompleto = [nombre, apellido].filter(Boolean).join(" ");
    if (!nombreCompleto) continue;
    out.push({
      nombre: nombreCompleto,
      telefono: cleanTextStr(get("telefono")),
      email: cleanTextStr(get("email")).toLowerCase(),
      fecha: toDateStr(get("fecha")),
      fondeo: cleanNumericStr(get("fondeo")),
      cuenta: cleanTextStr(get("cuenta")),
      comision: cleanNumericStr(get("comision")),
      mes: calificado ? toMonthStr(get("mes")) : "",
      calificado,
    });
  }
  return out;
}

function parseFinanzas(rows: unknown[][]): FinanzaRow[] {
  const header = detectHeaderRow(rows, FINANZA_MATCHERS);
  if (!header) return [];
  const out: FinanzaRow[] = [];
  for (let r = header.headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const get = cellGetter(row, header.map);
    const descripcion = cleanTextStr(get("descripcion"));
    const monto = cleanNumericStr(get("monto"));
    if (!descripcion || !monto) continue;
    out.push({
      tipo: toTipoFinanza(get("tipo")),
      fecha: toDateStr(get("fecha")),
      categoria: cleanTextStr(get("categoria")),
      descripcion,
      monto,
    });
  }
  return out;
}

function parseIngresos(rows: unknown[][], tipo: "spread" | "cpa"): IngresoRow[] {
  const header = detectHeaderRow(rows, INGRESO_MATCHERS);
  if (!header) return [];
  const out: IngresoRow[] = [];
  for (let r = header.headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const get = cellGetter(row, header.map);
    const montoOriginal = cleanNumericStr(get("montoOriginal"));
    if (!montoOriginal) continue;
    const fecha = toDateStr(get("fecha"));
    const mes = fecha ? fecha.slice(0, 7) : toMonthStr(get("mes"));
    if (!mes) continue;
    out.push({
      tipo,
      fecha: fecha || mes + "-01",
      mes,
      moneda: toMoneda(get("moneda")),
      montoOriginal,
      montoArs: cleanNumericStr(get("montoArs")),
      ahorroPct: cleanNumericStr(get("ahorroPct")),
      ahorroMonto: cleanNumericStr(get("ahorroMonto")),
    });
  }
  return out;
}

function parseWorkbook(wb: XLSX.WorkBook): Resultado {
  const res: Resultado = { clientes: [], finanzas: [], ingresos: [], hojasReconocidas: [], hojasIgnoradas: [] };
  for (const name of wb.SheetNames) {
    const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: "" });
    const tipo = clasificarHoja(name);
    if (!tipo) {
      res.hojasIgnoradas.push(name);
      continue;
    }
    if (tipo === "calificados") res.clientes.push(...parseClientes(raw, true));
    else if (tipo === "sin_calificar") res.clientes.push(...parseClientes(raw, false));
    else if (tipo === "finanzas") res.finanzas.push(...parseFinanzas(raw));
    else if (tipo === "spread") res.ingresos.push(...parseIngresos(raw, "spread"));
    else if (tipo === "cpa") res.ingresos.push(...parseIngresos(raw, "cpa"));
    res.hojasReconocidas.push(`${name} (${tipo})`);
  }
  return res;
}

export default function ImportTodo({ userId, onDone }: { userId: string; onDone: () => void }) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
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
      const res = parseWorkbook(wb);
      const total = res.clientes.length + res.finanzas.length + res.ingresos.length;
      if (total === 0) {
        setError(
          "No reconocí ninguna hoja con datos. Este importador busca hojas llamadas algo como \"Clientes calificados\", \"Clientes sin calificar\", \"Finanzas\", \"Ingresos Spread\" e \"Ingresos CPA\" (el formato que exporta Colchón y Cartera).",
        );
        setResultado(null);
      } else {
        setResultado(res);
      }
      setOpen(true);
    } catch {
      setError("No pude leer ese archivo. ¿Es un .xlsx válido?");
      setOpen(true);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function confirmImport() {
    if (!resultado || !userId) return;
    setImporting(true);

    const { data: settings } = await supabase.from("user_settings").select("usd_rate").eq("owner_id", userId).maybeSingle();
    const usdRate = settings?.usd_rate ?? 1570;

    const chunkSize = 200;

    if (resultado.clientes.length) {
      const payload = resultado.clientes.map((r) => ({
        owner_id: userId,
        nombre: r.nombre,
        telefono: r.telefono || null,
        email: r.email || null,
        fecha: r.fecha || null,
        fondeo: r.fondeo || null,
        cuenta: r.cuenta || null,
        comision: r.comision ? Number(r.comision) || null : r.calificado ? commissionForFondeo(r.fondeo) : null,
        calificado: r.calificado,
        mes_calificacion: r.calificado ? r.mes || null : null,
      }));
      for (let i = 0; i < payload.length; i += chunkSize) {
        await supabase.from("clientes").insert(payload.slice(i, i + chunkSize));
      }
    }

    if (resultado.finanzas.length) {
      const payload = resultado.finanzas.map((r) => ({
        owner_id: userId,
        tipo: r.tipo,
        fecha: r.fecha || null,
        categoria: r.categoria || null,
        descripcion: r.descripcion,
        monto: Number(r.monto),
      }));
      for (let i = 0; i < payload.length; i += chunkSize) {
        await supabase.from("finanzas").insert(payload.slice(i, i + chunkSize));
      }
    }

    if (resultado.ingresos.length) {
      const payload = resultado.ingresos.map((r) => {
        const montoOriginal = Number(r.montoOriginal);
        const montoArs = r.montoArs ? Number(r.montoArs) : r.moneda === "USD" ? montoOriginal * usdRate : montoOriginal;
        return {
          owner_id: userId,
          tipo: r.tipo,
          fecha: r.fecha,
          mes: r.mes,
          moneda: r.moneda,
          monto_original: montoOriginal,
          monto_ars: montoArs,
          ahorro_pct: r.tipo === "spread" && r.ahorroPct ? Number(r.ahorroPct) : null,
          ahorro_monto: r.tipo === "spread" && r.ahorroMonto ? Number(r.ahorroMonto) : null,
        };
      });
      for (let i = 0; i < payload.length; i += chunkSize) {
        await supabase.from("ingresos").insert(payload.slice(i, i + chunkSize));
      }
    }

    setImporting(false);
    setOpen(false);
    setResultado(null);
    onDone();
  }

  const total = resultado ? resultado.clientes.length + resultado.finanzas.length + resultado.ingresos.length : 0;
  const calificados = resultado?.clientes.filter((c) => c.calificado).length ?? 0;
  const sinCalificar = resultado ? resultado.clientes.length - calificados : 0;
  const spread = resultado?.ingresos.filter((i) => i.tipo === "spread").length ?? 0;
  const cpa = resultado?.ingresos.filter((i) => i.tipo === "cpa").length ?? 0;

  return (
    <>
      <input ref={fileInput} type="file" accept=".xlsx,.xls" onChange={handleFile} className="hidden" />
      <button type="button" onClick={() => fileInput.current?.click()} className="btn-primary">
        Importar todo desde Excel
      </button>

      <Modal open={open} title="Importar todo — backup completo" onClose={() => (importing ? null : setOpen(false))}>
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
          resultado && (
            <div>
              <p className="mb-3 text-[13px] text-ink-soft">
                {fileName} — encontré <span className="font-semibold text-ink">{total}</span> registros en{" "}
                {resultado.hojasReconocidas.length} hojas.
              </p>

              <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <Stat label="Clientes calificados" value={calificados} />
                <Stat label="Clientes sin calificar" value={sinCalificar} />
                <Stat label="Movimientos de Finanzas" value={resultado.finanzas.length} />
                <Stat label="Ingresos Spread" value={spread} />
                <Stat label="Ingresos CPA" value={cpa} />
              </div>

              <div className="mb-3 rounded-lg border border-line bg-surface-2 p-2.5 text-[11.5px]">
                <div className="font-semibold text-ink-soft">Hojas reconocidas:</div>
                <div className="text-ink-faint">{resultado.hojasReconocidas.join(" · ") || "ninguna"}</div>
                {resultado.hojasIgnoradas.length > 0 && (
                  <>
                    <div className="mt-1.5 font-semibold text-ink-soft">Hojas que ignoré (no matchean el formato):</div>
                    <div className="text-ink-faint">{resultado.hojasIgnoradas.join(" · ")}</div>
                  </>
                )}
              </div>

              <p className="mb-3 text-[13px] text-ink-soft">
                Los meses de calificación de los clientes calificados se importan tal cual vienen en el
                Excel (no se pisan por el mes actual), porque vienen de tu app anterior. Recordá que la
                comisión de esos meses ya pasados no se acredita a nadie — eso ya lo respeta el resto de la
                app.
              </p>

              <div className="mt-5 flex justify-between">
                <button onClick={() => setOpen(false)} className="btn-ghost" disabled={importing}>
                  Cancelar
                </button>
                <button onClick={confirmImport} className="btn-primary" disabled={importing || total === 0}>
                  {importing ? "Importando…" : `Importar ${total} registros`}
                </button>
              </div>
            </div>
          )
        )}
      </Modal>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-2.5">
      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="num text-lg font-semibold">{value}</div>
    </div>
  );
}
