"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, MessageCircle, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Cliente, ExnessCuentaCliente, ExnessEvento, ExnessRankingFila } from "@/lib/database.types";
import { esFalsa, type RevolutionCuenta } from "@/lib/revolution";
import { currentMonthKey, fmtDate, fmtDateTime, monthLabel, todayLocalISO } from "@/lib/utils";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";
import ClienteComentarios from "@/components/cliente-comentarios";
import RevisionGuardada from "@/components/revision-guardada";
import { PageSkeleton } from "@/components/skeleton";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const RANGOS = ["—", "US$ 0–10", "US$ 10–50", "US$ 50–250", "US$ 250–1.000", "US$ 1.000–5.000", "más de US$ 5.000"];
const EMOJI: Record<string, string> = {
  riesgo_falsa: "🚨",
  deposito_fallido: "💳",
  primer_deposito: "💰",
  primera_operacion: "🚀",
  volvio_a_operar: "🔁",
  recarga: "➕",
  baja_saldo: "📉",
  inactividad: "💤",
  cuenta_nueva: "🆕",
  sin_standard_plus: "⚠️",
};
const usd = (n: number) => "US$ " + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function mesAnterior(mk: string) {
  const [y, m] = mk.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function diasDesde(iso: string | null) {
  if (!iso) return null;
  return Math.round((new Date(todayLocalISO() + "T00:00:00").getTime() - new Date(iso + "T00:00:00").getTime()) / 86_400_000);
}

type Spread = { mes: string; monto: number; puesto: number | null };

/** Ficha de un cliente: contacto, qué dice Exness y Revolution, spread y puesto, avisos y comentarios. */
export default function ClientePage() {
  const { id } = useParams<{ id: string }>();
  const supabase = createClient();
  const notify = useToast();
  const [cargando, setCargando] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [cuentas, setCuentas] = useState<ExnessCuentaCliente[]>([]);
  const [eventos, setEventos] = useState<ExnessEvento[]>([]);
  const [revo, setRevo] = useState<RevolutionCuenta[]>([]);
  const [spread, setSpread] = useState<Spread[]>([]);
  const [ultimoContacto, setUltimoContacto] = useState<string | null>(null);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const { data: c } = await supabase.from("clientes").select("*").eq("id", id).maybeSingle();
    setCliente(c ?? null);
    if (!c) {
      setCargando(false);
      return;
    }
    const meses = [currentMonthKey(), mesAnterior(currentMonthKey())];
    const cuentasCliente = (c.cuenta ?? "").trim();
    const [{ data: ctas }, { data: ev }, { data: contactos }, ...rankings] = await Promise.all([
      supabase.rpc("exness_mis_cuentas"),
      supabase.from("exness_eventos").select("*").eq("cliente_id", id).order("created_at", { ascending: false }).limit(15),
      supabase.from("cliente_contactos").select("created_at").eq("cliente_id", id).order("created_at", { ascending: false }).limit(1),
      ...meses.map((m) => supabase.rpc("exness_ranking_spread", { p_mes: m })),
    ]);
    setCuentas((ctas ?? []).filter((x) => x.cliente_id === id));
    setEventos(ev ?? []);
    setUltimoContacto(contactos?.[0]?.created_at ?? null);
    setSpread(
      meses.map((mes, i) => {
        const filas: ExnessRankingFila[] = rankings[i].data ?? [];
        const pos = filas.findIndex((f) => f.cliente_id === id);
        return { mes, monto: pos >= 0 ? Number(filas[pos].reward_usd) : 0, puesto: pos >= 0 ? pos + 1 : null };
      }),
    );
    const numeros = [cuentasCliente, ...(ctas ?? []).filter((x) => x.cliente_id === id).map((x) => x.cuenta)].filter(Boolean);
    if (numeros.length > 0) {
      const { data: rv } = await supabase.from("revolution_cuentas").select("*").eq("owner_id", user.id).in("cuenta", numeros);
      setRevo(rv ?? []);
    }
    setCargando(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function yaLeEscribi() {
    if (!userId) return;
    const { error } = await supabase.from("cliente_contactos").insert({ owner_id: userId, cliente_id: id });
    if (error) {
      notify("No pudimos guardarlo.", "error");
      return;
    }
    setUltimoContacto(new Date().toISOString());
    notify("Anotado");
  }

  if (cargando) return <PageSkeleton />;
  if (!cliente) {
    return (
      <section className="animate-in">
        <Link href="/dashboard/clientes" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-accent">
          <ArrowLeft size={14} /> Clientes
        </Link>
        <div className={CARD}>No encontramos este cliente.</div>
      </section>
    );
  }

  const nombre1 = cliente.nombre.trim().split(/\s+/)[0];
  const wa = linkWhatsApp(cliente.telefono, `¡Hola ${nombre1}! ¿Cómo venís? Quería saber cómo te está yendo y si necesitás una mano con algo.`);
  const falsa = revo.some(esFalsa);
  const ultimaOp = cuentas.map((c) => c.ultima_operacion).filter(Boolean).sort().at(-1) ?? cliente.exness_ultima_operacion;
  const dias = diasDesde(ultimaOp ?? null);
  const base = cuentas[0];
  const neto = revo.length > 0 ? Math.max(...revo.map((r) => Number(r.neto_acumulado ?? 0))) : null;
  const contactoHace = ultimoContacto ? diasDesde(ultimoContacto.slice(0, 10)) : null;

  return (
    <section className="animate-in">
      <Link href="/dashboard/exness" className="mb-3 inline-flex items-center gap-1 text-[13px] font-semibold text-accent">
        <ArrowLeft size={14} /> Volver
      </Link>

      <div className={`${CARD} mb-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[20px] font-bold leading-tight">{cliente.nombre}</h2>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {cliente.calificado ? (
                <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">Calificado</span>
              ) : cliente.inactivo ? (
                <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink-faint">Inactivo</span>
              ) : (
                <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">Nuevo</span>
              )}
              {falsa && <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-bold uppercase text-danger">Falsa</span>}
              {base?.ftd && <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">Depositó</span>}
              {base?.ftt && <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">Opera</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary px-3 py-1.5 text-[12px]">
                <MessageCircle size={14} strokeWidth={2.2} /> WhatsApp
              </a>
            )}
            <button type="button" onClick={yaLeEscribi} className="btn-ghost px-3 py-1.5 text-[12px]">
              <Check size={14} strokeWidth={2.4} /> Ya le escribí
            </button>
            <Link href={`/dashboard/clientes?cliente=${id}`} className="btn-ghost px-3 py-1.5 text-[12px]">
              <Pencil size={13} strokeWidth={2.2} /> Editar
            </Link>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] sm:grid-cols-4">
          {[
            ["Teléfono", cliente.telefono || "—"],
            ["Correo", cliente.email || "—"],
            ["Cuenta", cliente.cuenta || "—"],
            ["Alta", cliente.fecha ? fmtDate(cliente.fecha) : "—"],
            ["Fondeo", cliente.fondeo ? "$" + cliente.fondeo : "—"],
            ["Último contacto", ultimoContacto ? (contactoHace === 0 ? "Hoy" : `Hace ${contactoHace} días`) : "Nunca anotado"],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[11px] text-ink-faint">{k}</dt>
              <dd className="truncate font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {userId && (
        <RevisionGuardada
          userId={userId}
          clienteId={id}
          cuentas={[cliente.cuenta?.trim(), ...cuentas.map((c) => c.cuenta)].filter(Boolean).join(",")}
          nombre={cliente.nombre}
          telefono={cliente.telefono}
          fondeo={cliente.fondeo}
        />
      )}

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className={CARD}>
          <h3 className="mb-2 text-[15px] font-semibold">Exness</h3>
          {cuentas.length === 0 ? (
            <p className="text-[13px] text-ink-faint">Todavía no está vinculado. Cargá el número de cuenta de Exness del cliente.</p>
          ) : (
            <>
              <p className="mb-2 text-[13px]">
                {dias === null ? "Sin operaciones registradas." : dias === 0 ? "Operó hoy." : `Última operación hace ${dias} día${dias === 1 ? "" : "s"}.`}
              </p>
              <p className="mb-1 text-[12px] text-ink-soft">
                Saldo: <b>{RANGOS[base.rango_saldo ?? 0]}</b> · Depósitos: {RANGOS[base.rango_deposito ?? 0]}
              </p>
              {neto !== null && (
                <p className="mb-2 text-[12px] text-ink-soft">
                  Neto depositado (Revolution): <b className="num">{usd(neto)}</b>
                </p>
              )}
              {cuentas.map((c) => (
                <div key={c.cuenta} className="flex flex-wrap items-center gap-x-3 border-t border-line py-1.5 text-[12px]">
                  <span className="num font-semibold">{c.cuenta}</span>
                  <span className="text-ink-faint">{[c.tipo_cuenta, c.plataforma].filter(Boolean).join(" · ")}</span>
                  <span className="ml-auto text-ink-soft">Últ. op.: {c.ultima_operacion ? fmtDate(c.ultima_operacion) : "—"}</span>
                </div>
              ))}
            </>
          )}
        </div>

        <div className={CARD}>
          <h3 className="mb-2 text-[15px] font-semibold">Spread que te da</h3>
          {spread.every((s) => s.monto === 0) ? (
            <p className="text-[13px] text-ink-faint">Sin spread registrado este mes ni el anterior.</p>
          ) : (
            spread.map((s) => (
              <div key={s.mes} className="flex items-baseline justify-between border-t border-line py-2 first:border-t-0">
                <span className="text-[13px] capitalize">{monthLabel(s.mes)}</span>
                <span className="num text-[14px] font-semibold">
                  {usd(s.monto)}
                  {s.puesto && <span className="ml-2 text-[12px] font-normal text-accent">#{s.puesto} del ranking</span>}
                </span>
              </div>
            ))
          )}
          <h3 className="mb-2 mt-4 text-[15px] font-semibold">Revolution (CPA)</h3>
          {revo.length === 0 ? (
            <p className="text-[13px] text-ink-faint">No aparece en el último corte importado.</p>
          ) : (
            revo.map((r) => (
              <div key={r.cuenta} className="border-t border-line py-2 text-[13px] first:border-t-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="num font-semibold">{r.cuenta}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${esFalsa(r) ? "bg-danger-soft text-danger" : "bg-success-soft text-success"}`}>
                    {esFalsa(r) ? "Falsa o no única" : "Usuario único"}
                  </span>
                  <span className="text-ink-soft">{r.estado}</span>
                </div>
                {r.detalle && <p className="mt-0.5 text-[12px] text-ink-faint">{r.detalle}</p>}
              </div>
            ))
          )}
        </div>
      </div>

      {eventos.length > 0 && (
        <div className={`${CARD} mb-4`}>
          <h3 className="mb-2 text-[15px] font-semibold">Avisos de este cliente</h3>
          {eventos.map((e) => (
            <div key={e.id} className="flex items-start gap-3 border-t border-line py-2 first:border-t-0">
              <span className="flex-none text-[16px]" aria-hidden="true">
                {EMOJI[e.tipo] ?? "🔔"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{e.detalle}</span>
                <span className="block text-[12px] text-ink-faint">{fmtDateTime(e.created_at)}</span>
              </span>
            </div>
          ))}
        </div>
      )}

      <div className={CARD}>
        <h3 className="mb-2 text-[15px] font-semibold">Comentarios</h3>
        <ClienteComentarios clienteId={id} userId={userId} />
      </div>
    </section>
  );
}
