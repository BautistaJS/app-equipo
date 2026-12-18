"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ExnessCuentaCliente, ExnessEvento, ExnessSyncEstado } from "@/lib/database.types";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import SectionCover from "@/components/section-cover";
import EmptyState from "@/components/empty-state";
import { PageSkeleton } from "@/components/skeleton";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

const TIPOS: Record<string, { label: string; emoji: string }> = {
  primer_deposito: { label: "Primer depósito", emoji: "💰" },
  primera_operacion: { label: "Primera operación", emoji: "🚀" },
  volvio_a_operar: { label: "Volvió a operar", emoji: "🔁" },
  recarga: { label: "Recargas", emoji: "➕" },
  baja_saldo: { label: "Bajó el saldo", emoji: "📉" },
  inactividad: { label: "Inactividad", emoji: "💤" },
  cuenta_nueva: { label: "Cuentas nuevas", emoji: "🆕" },
  sin_standard_plus: { label: "Sin Standard Plus", emoji: "⚠️" },
};

// Exness no da montos exactos, solo en qué rango está cada uno.
const RANGOS = ["—", "US$ 0–10", "US$ 10–50", "US$ 50–250", "US$ 250–1.000", "US$ 1.000–5.000", "más de US$ 5.000"];

export default function ExnessPage() {
  const supabase = createClient();
  const notify = useToast();
  const [cargando, setCargando] = useState(true);
  const [faltaMigracion, setFaltaMigracion] = useState(false);
  const [estado, setEstado] = useState<ExnessSyncEstado | null>(null);
  const [eventos, setEventos] = useState<ExnessEvento[]>([]);
  const [cuentas, setCuentas] = useState<ExnessCuentaCliente[]>([]);
  const [esAdmin, setEsAdmin] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [filtro, setFiltro] = useState("todos");

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: perfil }, { data: est }, { data: ev, error }, { data: ctas }] = await Promise.all([
      supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
      supabase.from("exness_sync_estado").select("*").eq("id", 1).maybeSingle(),
      supabase.from("exness_eventos").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.rpc("exness_mis_cuentas"),
    ]);
    setEsAdmin(!!perfil?.is_admin);
    setFaltaMigracion(!!error && /exness_eventos/.test(error.message));
    setEstado(est ?? null);
    setEventos(ev ?? []);
    setCuentas(ctas ?? []);
    setCargando(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sincronizar() {
    setSincronizando(true);
    try {
      const res = await fetch("/api/exness/sync", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) notify(json.error ?? "No se pudo sincronizar.", "error");
      else notify(`Listo: ${json.cuentas} cuentas revisadas, ${json.avisos} aviso${json.avisos === 1 ? "" : "s"}.`);
    } catch {
      notify("No se pudo sincronizar. Revisá tu conexión.", "error");
    }
    await load();
    setSincronizando(false);
  }

  if (cargando) return <PageSkeleton />;

  const visibles = filtro === "todos" ? eventos : eventos.filter((e) => e.tipo === filtro);
  const porCliente = new Map<string, ExnessCuentaCliente[]>();
  for (const c of cuentas) porCliente.set(c.cliente_id, [...(porCliente.get(c.cliente_id) ?? []), c]);

  // Para comprobar cómo llama Exness a cada tipo de cuenta.
  const tipos = new Map<string, number>();
  for (const c of cuentas) tipos.set(c.tipo_cuenta || "sin dato", (tipos.get(c.tipo_cuenta || "sin dato") ?? 0) + 1);

  return (
    <section className="animate-in">
      <SectionCover
        Icon={RefreshCw}
        title="Sincronización Exness"
        subtitle={
          estado?.ultima
            ? `Última sincronización: ${fmtDateTime(estado.ultima)} · ${estado.cuentas ?? 0} cuentas`
            : "Todavía no se sincronizó"
        }
        actions={
          esAdmin && (
            <button type="button" onClick={sincronizar} disabled={sincronizando} className="btn-ghost text-[13px]">
              {sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
            </button>
          )
        }
      />

      {faltaMigracion && (
        <div className={`${CARD} mb-4 text-[13px] text-warn`}>Falta activar la sección en la base de datos (migración 066).</div>
      )}
      {estado?.error && esAdmin && (
        <div className={`${CARD} mb-4 text-[13px] text-danger`}>
          <b>La última sincronización falló:</b> {estado.error}
        </div>
      )}

      <div className={`${CARD} mb-4`}>
        <h3 className="mb-3 text-[15px] font-semibold">Avisos</h3>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {[["todos", "Todos"], ...Object.entries(TIPOS).map(([k, v]) => [k, `${v.emoji} ${v.label}`])].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${
                filtro === id ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {visibles.length === 0 ? (
          <EmptyState
            variant="inbox"
            title="Todavía no hay avisos"
            subtitle="Cuando un cliente deposite, opere, recargue o se enfríe, aparece acá y te llega la notificación."
          />
        ) : (
          <div className="flex max-h-[60vh] flex-col overflow-y-auto">
            {visibles.map((e) => (
              <Link
                key={e.id}
                href={e.cliente_id ? `/dashboard/clientes?cliente=${e.cliente_id}` : "/dashboard/clientes"}
                className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0 hover:bg-surface-2"
              >
                <span className="flex-none text-[18px]" aria-hidden="true">
                  {TIPOS[e.tipo]?.emoji ?? "🔔"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">{e.detalle}</span>
                  <span className="block text-[12px] text-ink-faint">
                    {e.cuenta ? `Cuenta ${e.cuenta} · ` : ""}
                    {fmtDateTime(e.created_at)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <details className={`group ${CARD}`}>
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] font-semibold">
          <span className="flex-1">Clientes vinculados ({porCliente.size})</span>
          <span className="text-[12px] text-accent group-open:hidden">Ver lista</span>
          <span className="hidden text-[12px] text-accent group-open:inline">Ocultar</span>
          <ChevronDown size={16} strokeWidth={2.2} className="flex-none text-ink-faint transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="mt-2 max-h-[60vh] overflow-y-auto">
        <p className="mb-3 text-[12px] text-ink-faint">
          Se vinculan solos por el número de cuenta que cargaste en Clientes. Si abren otra cuenta, aparece debajo de su nombre.
          {tipos.size > 0 && ` Tipos de cuenta: ${Array.from(tipos, ([t, n]) => `${t} (${n})`).join(", ")}.`}
        </p>
        {porCliente.size === 0 ? (
          <EmptyState variant="people" title="Ningún cliente vinculado todavía" subtitle="Cargá el número de cuenta de Exness en cada cliente.">
            <Link href="/dashboard/clientes" className="btn-primary mt-2">
              Ir a Clientes
            </Link>
          </EmptyState>
        ) : (
          Array.from(porCliente.values()).map((lista) => (
            <details key={lista[0].cliente_id} className="border-t border-line first-of-type:border-t-0">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 py-2.5 text-[13px]">
                <span className="min-w-0 flex-1 truncate font-semibold">{lista[0].nombre}</span>
                {lista[0].ftd && <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">Depositó</span>}
                {lista[0].ftt && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Opera</span>}
                <span className="text-[12px] text-ink-faint">
                  {lista.length} cuenta{lista.length === 1 ? "" : "s"}
                </span>
              </summary>
              <div className="pb-2.5 pl-3">
                <p className="mb-1 text-[12px] text-ink-soft">
                  Depósitos: {RANGOS[lista[0].rango_deposito ?? 0]} · Saldo: {RANGOS[lista[0].rango_saldo ?? 0]}
                </p>
                {lista.map((c) => (
                  <div key={c.cuenta} className="flex flex-wrap items-center gap-x-3 py-1 text-[12px]">
                    <span className="num font-semibold">{c.cuenta}</span>
                    <span className="text-ink-faint">
                      {[c.tipo_cuenta, c.plataforma].filter(Boolean).join(" · ")}
                      {c.cuenta === c.cuenta_cargada ? " · la que cargaste" : ""}
                    </span>
                    <span className="ml-auto text-ink-soft">Últ. op.: {c.ultima_operacion ? fmtDate(c.ultima_operacion) : "—"}</span>
                  </div>
                ))}
              </div>
            </details>
          ))
        )}
        </div>
      </details>
    </section>
  );
}
