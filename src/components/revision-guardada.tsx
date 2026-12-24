"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { depositoDe, mensajeGuardado, NOMBRE_ERROR, type Guardado } from "@/lib/estado-cuenta";
import { fmtDate } from "@/lib/utils";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";
import { CifrasCuenta, ErroresCuenta } from "@/components/informe-cuenta";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

type Fila = { cuenta: string; desde: string | null; hasta: string | null; updated_at: string; datos: Guardado };

/** En la ficha: lo que salió la última vez que revisaste sus resúmenes, sin volver a subirlos. */
export default function RevisionGuardada(props: { userId: string; clienteId: string; cuentas: string; nombre: string; telefono: string | null; fondeo: string | null }) {
  const { userId, clienteId, cuentas, nombre, telefono, fondeo } = props;
  const supabase = createClient();
  const notify = useToast();
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const [netos, setNetos] = useState<Record<string, number | null>>({});
  const [aMano, setAMano] = useState<Record<string, string>>({});

  useEffect(() => {
    // Por ficha o por número de cuenta: el resumen pudo subirse antes de cargar al cliente.
    const numeros = cuentas.split(",").filter((n) => /^\d+$/.test(n));
    const filtro = [`cliente_id.eq.${clienteId}`, ...(numeros.length ? [`cuenta.in.(${numeros.join(",")})`] : [])].join(",");
    supabase
      .from("revisiones_cuentas")
      .select("cuenta, desde, hasta, updated_at, datos")
      .eq("owner_id", userId)
      .or(filtro)
      .order("updated_at", { ascending: false })
      .then(async ({ data, error }) => {
        const lista = error ? null : ((data ?? []) as Fila[]);
        if (lista?.length) {
          const { data: rv } = await supabase.from("revolution_cuentas").select("cuenta, neto_acumulado").eq("owner_id", userId).in("cuenta", lista.map((f) => f.cuenta));
          setNetos(Object.fromEntries((rv ?? []).map((r) => [r.cuenta, r.neto_acumulado])));
        }
        setFilas(lista);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, clienteId, cuentas]);

  // Sin la tabla (migración 087) la ficha queda como estaba.
  if (!filas) return null;

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      notify("Mensaje copiado.");
    } catch {
      notify("No se pudo copiar.", "error");
    }
  }

  async function guardar(f: Fila, cambios: Partial<Guardado>) {
    const datos = { ...f.datos, ...cambios };
    const { error } = await supabase.from("revisiones_cuentas").update({ datos }).eq("owner_id", userId).eq("cuenta", f.cuenta);
    if (error) return notify("No pudimos guardar.", "error");
    setFilas((l) => (l ?? []).map((x) => (x.cuenta === f.cuenta ? { ...x, datos } : x)));
    setBorrador((b) => {
      const resto = { ...b };
      delete resto[f.cuenta];
      return resto;
    });
    notify("Guardado.");
  }

  return (
    <div className={`${CARD} mb-4`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold">Revisión de su cuenta</h3>
        <Link href="/dashboard/exness?tab=revisar" className="text-[12px] font-semibold text-accent">
          {filas.length ? "Subir uno nuevo" : "Revisar resumen"}
        </Link>
      </div>
      {filas.length === 0 && <p className="text-[13px] text-ink-faint">Todavía no revisaste su resumen de Exness.</p>}
      {filas.map((f, i) => {
        const a = f.datos.informe;
        const deposito = depositoDe(f.datos, { fondeo, revolution: netos[f.cuenta] });
        const guardado = mensajeGuardado(f.datos, nombre, deposito);
        const mensaje = borrador[f.cuenta] ?? guardado;
        const wa = linkWhatsApp(telefono, mensaje);
        return (
          <details key={f.cuenta} open={i === 0} className="border-t border-line py-2 first-of-type:border-t-0">
            <summary className="cursor-pointer text-[13px]">
              <b className="num">{f.cuenta}</b>
              <span className="text-ink-faint">
                {f.desde && f.hasta ? ` · ${fmtDate(f.desde)} a ${fmtDate(f.hasta)}` : ""} · revisada el {fmtDate(f.updated_at.slice(0, 10))}
              </span>
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              {a ? (
                <>
                  <div>
                    <CifrasCuenta a={a} deposito={deposito} />
                  </div>
                  <div>
                    <ErroresCuenta a={a} />
                  </div>
                </>
              ) : (
                <p className="text-[13px] text-ink-soft">
                  {f.datos.errores.map((e) => NOMBRE_ERROR[e]).join(" · ") || "Sin errores claros."} Para ver las cifras y el detalle acá, volvé a subir su resumen una vez.
                </p>
              )}
              {!a && <p className="text-[13px]">{deposito ? `Depósito: US$${deposito.monto.toLocaleString("es-AR")}` : "En este resumen no figura el depósito."}</p>}
              {!deposito && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={aMano[f.cuenta] ?? ""}
                    onChange={(e) => setAMano({ ...aMano, [f.cuenta]: e.target.value })}
                    inputMode="decimal"
                    placeholder="¿Cuánto depositó? (US$)"
                    aria-label={`Cuánto depositó en la cuenta ${f.cuenta}`}
                    className="input w-52"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const monto = Number((aMano[f.cuenta] ?? "").replace(",", "."));
                      if (monto > 0) guardar(f, { depositoManual: monto, depositoUsado: monto });
                      else notify("Poné cuánto depositó.", "error");
                    }}
                    className="btn-primary px-3 py-1.5 text-[12px]"
                  >
                    Agregar depósito
                  </button>
                </div>
              )}
              <div>
                <div className="mb-1 text-[12px] font-semibold text-ink-soft">Mensaje para mandarle</div>
                <textarea value={mensaje} onChange={(e) => setBorrador({ ...borrador, [f.cuenta]: e.target.value })} rows={10} className="input w-full" aria-label={`Mensaje sobre la cuenta ${f.cuenta}`} />
              </div>
              <div className="flex flex-wrap gap-2">
                {mensaje !== guardado && (
                  <button type="button" onClick={() => guardar(f, { mensajeEditado: mensaje })} className="btn-primary px-3 py-1.5 text-[12px]">
                    Guardar cambios
                  </button>
                )}
                {f.datos.mensajeEditado && (
                  <button type="button" onClick={() => guardar(f, { mensajeEditado: undefined })} className="btn-ghost text-[12px]">
                    Volver al armado automático
                  </button>
                )}
                <button type="button" onClick={() => copiar(mensaje)} className="btn-ghost inline-flex items-center gap-1 text-[12px]">
                  <Copy size={14} /> Copiar mensaje
                </button>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-[12px]">
                    <MessageCircle size={14} /> Enviar por WhatsApp
                  </a>
                )}
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}
