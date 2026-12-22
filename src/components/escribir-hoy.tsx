"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { linkWhatsApp } from "@/lib/whatsapp";
import { todayLocalISO } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import { EVENTO_DESAFIO } from "@/components/desafio-semanal";

const DIAS = 14;
const MAXIMO = 5;

// Orden = prioridad. Los mensajes no mencionan saldos ni datos que el cliente no contó.
const MOTIVOS: Record<string, { motivo: string; mensaje: (nombre: string) => string }> = {
  riesgo_falsa: {
    motivo: "Puede retirar antes de los 60 días",
    mensaje: (n) => `¡Hola ${n}! ¿Cómo venís? Una consulta antes de que muevas fondos: si retirás en los primeros 60 días se pierden beneficios de tu cuenta. Avisame y lo vemos juntos 🙌`,
  },
  deposito_fallido: {
    motivo: "Le falló un depósito",
    mensaje: (n) => `¡Hola ${n}! Vi que tuviste un problema al depositar. ¿Querés que te ayude a resolverlo?`,
  },
  primer_deposito: {
    motivo: "Hizo su primer depósito",
    mensaje: (n) => `¡Hola ${n}! Felicitaciones por tu primer depósito 🙌 ¿Te doy una mano para arrancar a operar?`,
  },
  inactividad: {
    motivo: "Dejó de operar",
    mensaje: (n) => `¡Hola ${n}! ¿Cómo venís? Hace un tiempo que no hablamos, ¿te puedo ayudar en algo con tu cuenta?`,
  },
  baja_saldo: {
    motivo: "Le bajó el saldo",
    mensaje: (n) => `¡Hola ${n}! ¿Cómo venís con la cuenta? Cualquier duda que tengas te doy una mano.`,
  },
  sin_standard_plus: {
    motivo: "No opera en Standard Plus",
    mensaje: (n) => `¡Hola ${n}! Quería contarte sobre la cuenta Standard Plus, creo que te puede convenir. ¿Tenés un minuto?`,
  },
};
const PRIORIDAD = Object.keys(MOTIVOS);

type Pendiente = { clienteId: string; nombre: string; telefono: string | null; tipo: string };

/** Los clientes a los que conviene escribirles, según los avisos de Exness de los últimos días. */
export default function EscribirHoy() {
  const supabase = createClient();
  const notify = useToast();
  const [userId, setUserId] = useState<string | null>(null);
  const [lista, setLista] = useState<Pendiente[] | null>(null);
  const [hayAvisos, setHayAvisos] = useState(false);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString();
    const [{ data: eventos }, { data: contactos }] = await Promise.all([
      supabase
        .from("exness_eventos")
        .select("cliente_id, tipo, created_at")
        .eq("owner_id", user.id)
        .in("tipo", PRIORIDAD)
        .gte("created_at", desde)
        .not("cliente_id", "is", null),
      supabase.from("cliente_contactos").select("cliente_id, created_at").eq("owner_id", user.id).gte("created_at", desde),
    ]);
    setHayAvisos((eventos ?? []).length > 0);

    // Un aviso ya contestado (posterior contacto) no vuelve a aparecer.
    const contactado = new Map<string, number>();
    for (const c of contactos ?? []) {
      contactado.set(c.cliente_id, Math.max(contactado.get(c.cliente_id) ?? 0, Date.parse(c.created_at)));
    }
    const porCliente = new Map<string, string>();
    for (const e of eventos ?? []) {
      if (!e.cliente_id) continue;
      if (Date.parse(e.created_at) <= (contactado.get(e.cliente_id) ?? 0)) continue;
      const actual = porCliente.get(e.cliente_id);
      if (!actual || PRIORIDAD.indexOf(e.tipo) < PRIORIDAD.indexOf(actual)) porCliente.set(e.cliente_id, e.tipo);
    }
    if (porCliente.size === 0) {
      setLista([]);
      return;
    }
    const { data: clientes } = await supabase
      .from("clientes")
      .select("id, nombre, telefono")
      .in("id", Array.from(porCliente.keys()));
    setLista(
      (clientes ?? [])
        .map((c) => ({ clienteId: c.id, nombre: c.nombre, telefono: c.telefono, tipo: porCliente.get(c.id)! }))
        .sort((a, b) => PRIORIDAD.indexOf(a.tipo) - PRIORIDAD.indexOf(b.tipo) || a.nombre.localeCompare(b.nombre, "es")),
    );
  }

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function hecho(p: Pendiente) {
    if (!userId) return;
    const { error } = await supabase.from("cliente_contactos").insert({ owner_id: userId, cliente_id: p.clienteId });
    if (error) {
      notify("No pudimos guardarlo. Probá de nuevo.", "error");
      return;
    }
    setLista((l) => (l ?? []).filter((x) => x.clienteId !== p.clienteId));
    // Cuenta como el seguimiento del plan de hoy (una sola vez por día).
    const hoy = todayLocalISO();
    const { count } = await supabase
      .from("actividad_log")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", userId)
      .eq("fecha", hoy)
      .eq("tipo", "seguimiento");
    if (!count) {
      await supabase.from("actividad_log").insert({ owner_id: userId, tipo: "seguimiento", cantidad: 1, fecha: hoy });
      window.dispatchEvent(new Event(EVENTO_DESAFIO));
    }
  }

  // Sin avisos recientes la tarjeta no ocupa lugar.
  if (!lista || !hayAvisos) return null;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold">A quién escribir hoy</h3>
        {lista.length > MAXIMO && (
          <Link href="/dashboard/exness" className="text-[12px] font-semibold text-accent">
            y {lista.length - MAXIMO} más
          </Link>
        )}
      </div>
      {lista.length === 0 ? (
        <p className="text-[13px] font-semibold text-success">Ya les escribiste a todos ✓</p>
      ) : (
        lista.slice(0, MAXIMO).map((p) => {
          const { motivo, mensaje } = MOTIVOS[p.tipo];
          const link = linkWhatsApp(p.telefono, mensaje(p.nombre.trim().split(/\s+/)[0]));
          return (
            <div key={p.clienteId} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5">
              <div className="min-w-[150px] flex-1">
                <Link href={`/dashboard/clientes/${p.clienteId}`} className="block truncate text-[13px] font-semibold">
                  {p.nombre}
                </Link>
                <div className="text-[12px] text-ink-faint">{motivo}</div>
              </div>
              {link ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className="btn-primary flex-none px-3 py-1.5 text-[12px]">
                  <MessageCircle size={14} strokeWidth={2.2} /> WhatsApp
                </a>
              ) : (
                <Link href={`/dashboard/clientes?cliente=${p.clienteId}`} className="btn-ghost flex-none text-[12px]">
                  {p.telefono ? "Revisar número" : "Cargar teléfono"}
                </Link>
              )}
              <button type="button" onClick={() => hecho(p)} className="btn-ghost flex-none text-[12px]" aria-label={`Marcar a ${p.nombre} como hecho`}>
                <Check size={14} strokeWidth={2.4} /> Hecho
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}
