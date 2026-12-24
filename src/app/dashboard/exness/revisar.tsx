"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, FileUp, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Comparacion from "./comparacion";
import { analizar, leerEstado, leerHistorialCsv, mensajeRevision, resumir, REGLAS, type Analisis, type Estado } from "@/lib/estado-cuenta";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const usd = (n: number) => (n < 0 ? "-" : "") + "US$" + Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Pasa el PDF a renglones de texto en el navegador: el archivo no se sube a ningún lado. */
async function renglonesDelPdf(archivo: File) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
  const renglones: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    // Se juntan los textos que están a la misma altura y se ordenan de izquierda a derecha.
    const filas: { y: number; celdas: { x: number; t: string }[] }[] = [];
    for (const it of items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const [, , , , x, y] = it.transform as number[];
      let fila = filas.find((f) => Math.abs(f.y - y) < 3);
      if (!fila) filas.push((fila = { y, celdas: [] }));
      fila.celdas.push({ x, t: it.str.trim() });
    }
    for (const f of filas.sort((a, b) => b.y - a.y)) renglones.push(f.celdas.sort((a, b) => a.x - b.x).map((c) => c.t).join(" "));
  }
  return renglones;
}

type Revision = { analisis: Analisis; estado: Estado; cuenta: string | null; cliente: { id: string; nombre: string; telefono: string | null } | null };

export default function Revisar({ userId }: { userId: string }) {
  const supabase = createClient();
  const notify = useToast();
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rev, setRev] = useState<Revision | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [version, setVersion] = useState(0);
  const [numero, setNumero] = useState("");

  /** Guarda solo el resumen de resultados (una fila por cuenta: el PDF nuevo pisa al anterior). */
  async function guardar(estado: Estado, analisis: Analisis, clienteId: string | null) {
    if (!estado.cuenta) return false;
    const fecha = (t: number) => new Date(t).toISOString().slice(0, 10);
    const { error } = await supabase.from("revisiones_cuentas").upsert({
      owner_id: userId,
      cuenta: estado.cuenta,
      cliente_id: clienteId,
      desde: fecha(estado.operaciones[0].abre),
      hasta: fecha(Math.max(...estado.operaciones.map((o) => o.cierra))),
      datos: resumir(analisis),
      updated_at: new Date().toISOString(),
    });
    return !error;
  }

  async function buscarCliente(cuenta: string): Promise<Revision["cliente"]> {
    const { data } = await supabase.from("clientes").select("id, nombre, telefono").eq("owner_id", userId).eq("cuenta", cuenta).limit(1);
    return data?.[0] ?? null;
  }

  /** El CSV no dice de qué cuenta es: se la pone a mano para vincular al cliente y guardarlo. */
  async function asignarCuenta() {
    const cuenta = numero.trim();
    if (!rev || !/^\d{4,}$/.test(cuenta)) return notify("Poné el número de cuenta (solo números).", "error");
    const cliente = await buscarCliente(cuenta);
    if (await guardar({ ...rev.estado, cuenta }, rev.analisis, cliente?.id ?? null)) {
      notify("Guardada en la comparación.");
      setVersion((v) => v + 1);
    } else notify("No se pudo guardar. ¿Corriste la migración 087?", "error");
    setRev({ ...rev, cuenta, cliente });
    setMensaje(mensajeRevision(rev.analisis, cliente?.nombre ?? null));
  }

  async function cargar(archivos: File[]) {
    setLeyendo(true);
    setError(null);
    setRev(null);
    const fallaron: string[] = [];
    let mostrado = false;
    let guardadas = 0;
    for (const archivo of archivos) {
      try {
        const estado = /\.csv$/i.test(archivo.name) ? leerHistorialCsv(await archivo.text()) : leerEstado(await renglonesDelPdf(archivo));
        if (estado.operaciones.length === 0) {
          fallaron.push(archivo.name);
          continue;
        }
        let cliente: Revision["cliente"] = null;
        if (estado.cuenta) cliente = await buscarCliente(estado.cuenta);
        const analisis = analizar(estado);
        if (await guardar(estado, analisis, cliente?.id ?? null)) guardadas++;
        // Con varios archivos, abajo se muestra el detalle del primero.
        if (!mostrado) {
          mostrado = true;
          setRev({ analisis, estado, cuenta: estado.cuenta, cliente });
          setNumero("");
          setMensaje(mensajeRevision(analisis, cliente?.nombre ?? null));
        }
      } catch (e) {
        console.error(e);
        fallaron.push(archivo.name);
      }
    }
    if (fallaron.length) setError(`No pude leer: ${fallaron.join(", ")}. Tiene que ser el PDF del resumen de cuenta o el CSV del historial de Exness, con operaciones cerradas.`);
    if (guardadas) {
      notify(guardadas === 1 ? "Guardada en la comparación." : `${guardadas} cuentas guardadas en la comparación.`);
      setVersion((v) => v + 1);
    }
    setLeyendo(false);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje);
      notify("Mensaje copiado.");
    } catch {
      notify("No se pudo copiar.", "error");
    }
  }

  const a = rev?.analisis;
  const wa = rev?.cliente ? linkWhatsApp(rev.cliente.telefono, mensaje) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className={CARD}>
        <h3 className="text-[15px] font-semibold">Revisión de cuenta</h3>
        <p className="mb-3 mt-1 text-[13px] text-ink-soft">Subí el resumen (PDF) o el historial (CSV) de Exness y te marco los errores y el mensaje para el cliente. Podés elegir varios a la vez. El archivo no se guarda ni sale de tu dispositivo: solo queda el resumen de resultados, para comparar.</p>
        <label className="btn-primary inline-flex cursor-pointer items-center gap-2">
          <FileUp size={15} /> {leyendo ? "Leyendo…" : "Elegir archivo"}
          <input
            type="file"
            accept=".pdf,.csv"
            multiple
            className="sr-only"
            disabled={leyendo}
            onChange={(e) => {
              const f = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (f.length) cargar(f);
            }}
          />
        </label>
        {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
      </div>

      {a && rev && (
        <>
          <div className={CARD}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-semibold">
                {rev.cliente ? (
                  <Link href={`/dashboard/clientes/${rev.cliente.id}`} className="hover:text-accent">
                    {rev.cliente.nombre}
                  </Link>
                ) : (
                  "Cuenta"
                )}{" "}
                <span className="num text-ink-faint">{rev.cuenta}</span>
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
              {[
                ["puso de afuera", a.sinPlata ? "—" : usd(a.depositado)],
                ["retiró afuera", a.sinPlata ? "—" : usd(a.retirado)],
                ["resultado operando", usd(a.neto)],
                [`ganadas de ${a.total}`, String(a.ganadas)],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-surface-2 px-2 py-2">
                  <div className="num text-[17px] font-bold">{v}</div>
                  <div className="text-[11px] text-ink-faint">{l}</div>
                </div>
              ))}
            </div>
            {a.sinPlata && (
              <p className="mt-2 text-[12px] text-warn">
                El CSV trae solo las operaciones: no dice cuánto depositó ni cuánto tenía, así que no se mide el riesgo por operación. Para eso pedile el resumen en PDF.
              </p>
            )}
            {a.sinPlata && !rev.cuenta && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="numeric" placeholder="N.º de cuenta" aria-label="Número de cuenta de este historial" className="input w-44" />
                <button type="button" onClick={asignarCuenta} className="btn-primary px-3 py-1.5 text-[12px]">
                  Guardar y comparar
                </button>
              </div>
            )}
            {a.inicial > 0 && a.desde && (
              <p className="mt-2 text-[12px] text-warn">
                Cuando empieza este resumen (primera operación: {new Date(a.desde).toLocaleDateString("es-AR", { timeZone: "UTC" })}) ya había {usd(a.inicial)} en la cuenta, así que esa carga no
                figura acá. Para verla, descargá el resumen desde que abrió la cuenta.
              </p>
            )}
          </div>

          <div className={CARD}>
            <h3 className="mb-2 text-[15px] font-semibold">Errores, del más grave al menor</h3>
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
            <p className="mt-3 text-[12px] text-ink-faint">
              Reglas para darle: {REGLAS.join("; ")}. El resumen muestra el stop con el que se cerró cada operación, no si lo movió antes.
            </p>
          </div>

          <div className={CARD}>
            <h3 className="mb-2 text-[15px] font-semibold">Mensaje para mandarle</h3>
            <textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} rows={14} className="input w-full" aria-label="Mensaje para el cliente" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={copiar} className="btn-ghost inline-flex items-center gap-1 text-[13px]">
                <Copy size={14} /> Copiar
              </button>
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex items-center gap-1 text-[13px]">
                  <MessageCircle size={14} /> Enviar por WhatsApp
                </a>
              )}
            </div>
          </div>
        </>
      )}

      <Comparacion userId={userId} version={version} />
    </div>
  );
}
