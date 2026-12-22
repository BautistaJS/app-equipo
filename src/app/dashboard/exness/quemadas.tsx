"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fmtDate, todayLocalISO } from "@/lib/utils";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";
import EmptyState from "@/components/empty-state";
import PorQue from "./por-que";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const entero = (n: number) => "US$" + n.toLocaleString("es-AR", { maximumFractionDigits: 0 });

type Fila = {
  cuenta: string;
  neto: number;
  primer_deposito: string | null;
  rango_saldo: number;
  ultima_operacion: string | null;
  cliente_id: string | null;
  nombre: string | null;
};

const dias = (iso: string | null) =>
  iso ? Math.round((new Date(todayLocalISO() + "T00:00:00").getTime() - new Date(iso.slice(0, 10) + "T00:00:00").getTime()) / 86_400_000) : null;

function tabla(filas: Fila[], grupos: [string, (f: Fila) => boolean][]) {
  return grupos.map(([nombre, en]) => {
    const g = filas.filter(en);
    const q = g.filter((f) => f.rango_saldo <= 1).length;
    return { nombre, total: g.length, quemadas: q, pct: g.length ? Math.round((q / g.length) * 100) : 0 };
  });
}

function Tabla({ titulo, filas }: { titulo: string; filas: { nombre: string; total: number; quemadas: number; pct: number }[] }) {
  return (
    <div>
      <div className="mb-1 text-[12px] font-semibold text-ink-soft">{titulo}</div>
      {filas.map((f) => (
        <div key={f.nombre} className="mb-1.5">
          <div className="flex items-baseline justify-between text-[13px]">
            <span>{f.nombre}</span>
            <span className="num text-ink-soft">
              {f.quemadas} de {f.total} · <b>{f.pct}%</b>
            </span>
          </div>
          <div className="mt-0.5 h-1.5 rounded-full bg-surface-2">
            <div className="h-1.5 rounded-full" style={{ width: `${Math.max(f.quemadas ? 3 : 0, f.pct)}%`, background: "var(--danger)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Cuentas con plata depositada que hoy tienen menos de US$10: cuántas son, cuándo pasa y a quién escribirle para reactivarlas. */
export default function Quemadas({ userId, esAdmin }: { userId: string; esAdmin: boolean }) {
  const supabase = createClient();
  const notify = useToast();
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [telefonos, setTelefonos] = useState<Record<string, string | null>>({});
  const [contactados, setContactados] = useState<Record<string, string>>({});
  const [cantidad, setCantidad] = useState(30);

  async function load() {
    const { data } = await supabase.rpc("exness_cuentas_saldo");
    const f: Fila[] = (data ?? []).map((r) => ({ ...r, neto: Number(r.neto) }));
    setFilas(f);
    const ids = Array.from(new Set(f.filter((x) => x.rango_saldo <= 1 && x.cliente_id).map((x) => x.cliente_id as string)));
    if (ids.length === 0) return;
    const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [{ data: cl }, { data: co }] = await Promise.all([
      supabase.from("clientes").select("id, telefono").in("id", ids),
      supabase.from("cliente_contactos").select("cliente_id, created_at").eq("owner_id", userId).in("cliente_id", ids).gte("created_at", desde),
    ]);
    setTelefonos(Object.fromEntries((cl ?? []).map((c) => [c.id, c.telefono])));
    const ult: Record<string, string> = {};
    for (const c of co ?? []) if (!ult[c.cliente_id] || c.created_at > ult[c.cliente_id]) ult[c.cliente_id] = c.created_at;
    setContactados(ult);
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function hecho(id: string) {
    const { error } = await supabase.from("cliente_contactos").insert({ owner_id: userId, cliente_id: id });
    if (error) return notify("No pudimos guardarlo.", "error");
    setContactados((c) => ({ ...c, [id]: new Date().toISOString() }));
    notify("Anotado");
  }

  if (!filas) return <div className={`${CARD} text-[13px] text-ink-faint`}>Cargando…</div>;
  if (filas.length === 0) {
    return (
      <div className={CARD}>
        <EmptyState variant="chart" title="Todavía no hay datos" subtitle="Hace falta el corte de Revolution (pestaña Revolution) y la sincronización de Exness." />
      </div>
    );
  }

  const quemadas = filas.filter((f) => f.rango_saldo <= 1);
  const pct = Math.round((quemadas.length / filas.length) * 100);
  const porMonto = tabla(filas, [
    ["Depositaron US$100 a 299", (f) => f.neto < 300],
    ["Depositaron US$300 a 599", (f) => f.neto >= 300 && f.neto < 600],
    ["Depositaron US$600 o más", (f) => f.neto >= 600],
  ]);
  const antig = (f: Fila) => dias(f.primer_deposito) ?? 9999;
  const porEdad = tabla(filas, [
    ["Depositaron hace 30 días o menos", (f) => antig(f) <= 30],
    ["Hace 31 a 90 días", (f) => antig(f) > 30 && antig(f) <= 90],
    ["Hace más de 90 días", (f) => antig(f) > 90],
  ]);
  // Primero los que todavía no contactaste, después los que ya escribiste en los últimos 30 días.
  const lista = [...quemadas].sort((a, b) => {
    const ca = a.cliente_id && contactados[a.cliente_id] ? 1 : 0;
    const cb = b.cliente_id && contactados[b.cliente_id] ? 1 : 0;
    return ca - cb || b.neto - a.neto;
  });

  return (
    <div className="flex flex-col gap-4">
      <div className={CARD}>
        <h3 className="text-[15px] font-semibold">Cuántos queman la cuenta</h3>
        <p className="mt-1 text-[13px]">
          <b className="num text-danger">
            {quemadas.length} de {filas.length} ({pct}%)
          </b>{" "}
          de tus cuentas con al menos US$100 depositados tienen hoy menos de US$10.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Tabla titulo="Según lo depositado" filas={porMonto} />
          <Tabla titulo="Según cuándo depositaron" filas={porEdad} />
        </div>
        <p className="mt-3 text-[12px] text-ink-faint">
          Saldo según el rango de Exness (se actualiza cada hora) y depósito neto según el último corte de Revolution. Si alguien retiró después del corte, también puede figurar acá sin haber perdido todo.
        </p>
      </div>

      <PorQue esAdmin={esAdmin} />

      <div className={CARD}>
        <h3 className="mb-1 text-[15px] font-semibold">A quién escribirle para que vuelva</h3>
        <p className="mb-3 text-[12px] text-ink-faint">De mayor a menor depósito. Los que ya marcaste como escritos en los últimos 30 días van al final.</p>
        {lista.length === 0 ? (
          <p className="text-[13px] text-ink-faint">Ninguna cuenta quemada por ahora.</p>
        ) : (
          lista.slice(0, cantidad).map((f) => {
            const escrito = f.cliente_id ? contactados[f.cliente_id] : null;
            const wa = f.cliente_id
              ? linkWhatsApp(telefonos[f.cliente_id], `¡Hola ${f.nombre?.trim().split(/\s+/)[0]}! ¿Cómo venís con el trading? Si querés repasamos qué pasó y armamos un plan para volver más cuidado 💪`)
              : null;
            const sinOp = dias(f.ultima_operacion);
            return (
              <div key={f.cuenta} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-2.5 first:border-t-0 ${escrito ? "opacity-60" : ""}`}>
                <div className="min-w-[170px] flex-1">
                  {f.cliente_id ? (
                    <Link href={`/dashboard/clientes/${f.cliente_id}`} className="text-[13px] font-semibold hover:text-accent">
                      {f.nombre}
                    </Link>
                  ) : (
                    <span className="text-[13px] font-semibold">Cuenta {f.cuenta}</span>
                  )}
                  <div className="text-[12px] text-ink-faint">
                    {f.cliente_id ? `${f.cuenta} · ` : "Sin cargar en Clientes · "}
                    depositó {entero(f.neto)}
                    {f.primer_deposito ? ` el ${fmtDate(f.primer_deposito)}` : ""}
                    {sinOp !== null ? ` · última operación hace ${sinOp} días` : ""}
                  </div>
                </div>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary flex-none px-3 py-1.5 text-[12px]">
                    <MessageCircle size={14} strokeWidth={2.2} /> WhatsApp
                  </a>
                )}
                {f.cliente_id &&
                  (escrito ? (
                    <span className="text-[12px] text-ink-faint">Escrito {fmtDate(escrito.slice(0, 10))}</span>
                  ) : (
                    <button type="button" onClick={() => hecho(f.cliente_id as string)} className="btn-ghost flex-none text-[12px]">
                      <Check size={14} strokeWidth={2.4} /> Ya le escribí
                    </button>
                  ))}
              </div>
            );
          })
        )}
        {lista.length > cantidad && (
          <button type="button" onClick={() => setCantidad(cantidad + 30)} className="btn-ghost mt-3 text-[12px]">
            Ver más ({lista.length - cantidad})
          </button>
        )}
      </div>
    </div>
  );
}
