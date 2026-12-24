"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, FileUp, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Comparacion from "./comparacion";
import { CifrasCuenta, ErroresCuenta } from "@/components/informe-cuenta";
import { analizar, depositoDe, leerEstado, leerHistorialCsv, mensajeRevision, resumir, type Analisis, type Estado, type Guardado } from "@/lib/estado-cuenta";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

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

type Revision = { analisis: Analisis; estado: Estado; cuenta: string | null; cliente: Cliente; revolution: number | null; depositoManual?: number };
type Cliente = { id: string; nombre: string; telefono: string | null; fondeo: string | null } | null;

export default function Revisar({ userId }: { userId: string }) {
  const supabase = createClient();
  const notify = useToast();
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rev, setRev] = useState<Revision | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [version, setVersion] = useState(0);
  const [numero, setNumero] = useState("");
  const [aMano, setAMano] = useState("");

  /** Guarda solo el resumen de resultados (una fila por cuenta: el PDF nuevo pisa al anterior). */
  async function guardar(r: Revision, texto?: string) {
    const { estado, analisis } = r;
    const dep = depositoDe({ depositado: analisis.depositado, depositoManual: r.depositoManual }, { fondeo: r.cliente?.fondeo, revolution: r.revolution });
    // Solo se guarda como editado si es distinto del que arma la app.
    const editado = texto && texto !== mensajeRevision(analisis, r.cliente?.nombre ?? null, dep) ? texto : undefined;
    if (!r.cuenta) return false;
    const fecha = (t: number) => new Date(t).toISOString().slice(0, 10);
    const { error } = await supabase.from("revisiones_cuentas").upsert({
      owner_id: userId,
      cuenta: r.cuenta,
      cliente_id: r.cliente?.id ?? null,
      desde: fecha(estado.operaciones[0].abre),
      hasta: fecha(Math.max(...estado.operaciones.map((o) => o.cierra))),
      datos: { ...resumir(analisis), informe: analisis, mensajeEditado: editado, depositoManual: r.depositoManual, depositoUsado: dep?.monto ?? null },
      updated_at: new Date().toISOString(),
    });
    return !error;
  }

  /** Lo que ya está anotado de esa cuenta: el cliente y el neto de Revolution. */
  async function buscarAnotado(cuenta: string | null): Promise<{ cliente: Cliente; revolution: number | null; depositoManual?: number }> {
    if (!cuenta) return { cliente: null, revolution: null };
    const [{ data: previa }, { data: cl }, { data: rv }] = await Promise.all([
      // El depósito que hayas puesto a mano no se pierde al volver a subir el resumen.
      supabase.from("revisiones_cuentas").select("datos").eq("owner_id", userId).eq("cuenta", cuenta).limit(1),

      supabase.from("clientes").select("id, nombre, telefono, fondeo").eq("owner_id", userId).eq("cuenta", cuenta).limit(1),
      supabase.from("revolution_cuentas").select("neto_acumulado").eq("owner_id", userId).eq("cuenta", cuenta).limit(1),
    ]);
    return { cliente: cl?.[0] ?? null, revolution: rv?.[0]?.neto_acumulado ?? null, depositoManual: (previa?.[0]?.datos as Guardado | undefined)?.depositoManual };
  }

  const armarMensaje = (r: Revision) =>
    mensajeRevision(r.analisis, r.cliente?.nombre ?? null, depositoDe({ depositado: r.analisis.depositado, depositoManual: r.depositoManual }, { fondeo: r.cliente?.fondeo, revolution: r.revolution }));

  /** Guarda, muestra el resultado y rearma el mensaje. */
  async function actualizar(nueva: Revision) {
    if (nueva.cuenta) {
      if (await guardar(nueva)) {
        notify("Guardada en la comparación.");
        setVersion((v) => v + 1);
      } else notify("No se pudo guardar. ¿Corriste la migración 087?", "error");
    }
    setRev(nueva);
    setMensaje(armarMensaje(nueva));
  }

  /** El CSV no dice de qué cuenta es: se la pone a mano para vincular al cliente y guardarlo. */
  async function asignarCuenta() {
    const cuenta = numero.trim();
    if (!rev || !/^\d{4,}$/.test(cuenta)) return notify("Poné el número de cuenta (solo números).", "error");
    const anotado = await buscarAnotado(cuenta);
    await actualizar({ ...rev, cuenta, ...anotado, depositoManual: rev.depositoManual ?? anotado.depositoManual });
  }

  async function ponerDeposito() {
    const monto = Number(aMano.replace(",", "."));
    if (!rev || !(monto > 0)) return notify("Poné cuánto depositó.", "error");
    await actualizar({ ...rev, depositoManual: monto });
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
        const analisis = analizar(estado);
        const nueva: Revision = { analisis, estado, cuenta: estado.cuenta, ...(await buscarAnotado(estado.cuenta)) };
        if (await guardar(nueva)) guardadas++;
        // Con varios archivos, abajo se muestra el detalle del primero.
        if (!mostrado) {
          mostrado = true;
          setRev(nueva);
          setMensaje(armarMensaje(nueva));
          setNumero("");
          setAMano("");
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
  const deposito = rev ? depositoDe({ depositado: rev.analisis.depositado, depositoManual: rev.depositoManual }, { fondeo: rev.cliente?.fondeo, revolution: rev.revolution }) : null;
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
            <CifrasCuenta a={a} deposito={deposito} />
            {!deposito && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input value={aMano} onChange={(e) => setAMano(e.target.value)} inputMode="decimal" placeholder="¿Cuánto depositó? (US$)" aria-label="Cuánto depositó" className="input w-52" />
                <button type="button" onClick={ponerDeposito} className="btn-primary px-3 py-1.5 text-[12px]">
                  Agregar depósito
                </button>
              </div>
            )}
            {a.sinPlata && !rev.cuenta && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="numeric" placeholder="N.º de cuenta" aria-label="Número de cuenta de este historial" className="input w-44" />
                <button type="button" onClick={asignarCuenta} className="btn-primary px-3 py-1.5 text-[12px]">
                  Guardar y comparar
                </button>
              </div>
            )}
          </div>

          <div className={CARD}>
            <h3 className="mb-2 text-[15px] font-semibold">Errores, del más grave al menor</h3>
            <ErroresCuenta a={a} />
          </div>

          <div className={CARD}>
            <h3 className="mb-2 text-[15px] font-semibold">Mensaje para mandarle</h3>
            <textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} onBlur={() => {
              // Lo que edites queda guardado en la ficha.
              if (rev.cuenta) guardar(rev, mensaje);
            }} rows={14} className="input w-full" aria-label="Mensaje para el cliente" />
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
