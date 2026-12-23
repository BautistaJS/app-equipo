"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ExnessCuentaCliente } from "@/lib/database.types";
import { currentMonthKey, fmtDate, todayLocalISO } from "@/lib/utils";
import { mesAnterior } from "@/lib/reportes";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const DIAS_PARADO = 4;
const SPREAD_POCO = 2; // US$ en el mes

type Grupo = "parados" | "sin_saldo" | "nunca" | "poco";

const GRUPOS: Record<Grupo, { titulo: string; ayuda: string; mensaje: string }> = {
  parados: {
    titulo: "Con saldo, pero parados",
    ayuda: `Tienen más de US$10 y no operan hace ${DIAS_PARADO} días o más.`,
    mensaje: "Hola {nombre}! Cómo andás?\nEstoy viendo cómo viene cada uno y vi que hace unos días no operás. Qué pasó? Tiempo, dudas, te fue mal? Contame tranqui así veo cómo darte una mano",
  },
  sin_saldo: {
    titulo: "Sin saldo",
    ayuda: "Tienen de 0 a 10. No empujes a depositar: primero entender qué pasó.",
    mensaje: "Hola {nombre}! Cómo andás?\nVi que la cuenta quedó en casi nada y quería saber cómo estás con eso. Qué pasó? No hace falta que cargues nada, solo quiero entender",
  },
  nunca: {
    titulo: "Depositaron y nunca operaron",
    ayuda: "Suele ser que no saben por dónde empezar.",
    mensaje: "Hola {nombre}! Cómo va?\nVi que cargaste la cuenta pero todavía no arrancaste. Te trabaste en algo? Si querés hacemos la primera juntos en demo",
  },
  poco: {
    titulo: "Operan muy poco",
    ayuda: `Operaron hace poco, pero dieron menos de US$${SPREAD_POCO} de spread este mes y el anterior.`,
    mensaje: "Hola {nombre}! Cómo venís?\nTe veo operando tranqui. Cómo te estás sintiendo? Hay algo que te esté costando?",
  },
};
const ORDEN: Grupo[] = ["parados", "nunca", "poco", "sin_saldo"];
const GUARDADO = "reactivar-mensajes";

type Persona = { id: string; nombre: string; telefono: string | null | undefined; ultima: string | null; saldo: number | null; ftd: boolean };

const diasDesde = (iso: string) => Math.round((new Date(todayLocalISO() + "T00:00:00").getTime() - new Date(iso + "T00:00:00").getTime()) / 86_400_000);

async function leerTelefonos(supabase: ReturnType<typeof createClient>, userId: string) {
  const filas: { id: string; telefono: string | null }[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data } = await supabase.from("clientes").select("id, telefono").eq("owner_id", userId).not("cuenta", "is", null).order("id").range(desde, desde + 999);
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return { data: filas };
  }
}

/** A quién escribirle porque no opera o casi no opera, con el mensaje listo según el motivo probable. */
export default function Reactivar({ userId, cuentas }: { userId: string; cuentas: ExnessCuentaCliente[] }) {
  const supabase = createClient();
  const notify = useToast();
  const [grupo, setGrupo] = useState<Grupo>("parados");
  const [telefonos, setTelefonos] = useState<Record<string, string | null>>({});
  const [contactos, setContactos] = useState<{ cliente_id: string; created_at: string }[]>([]);
  const [spread, setSpread] = useState<Map<string, number> | null>(null);
  const [mensajes, setMensajes] = useState<Partial<Record<Grupo, string>>>({});

  useEffect(() => {
    try {
      setMensajes(JSON.parse(localStorage.getItem(GUARDADO) ?? "{}"));
    } catch {}
    const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const mes = currentMonthKey();
    Promise.all([
      leerTelefonos(supabase, userId),
      supabase.from("cliente_contactos").select("cliente_id, created_at").eq("owner_id", userId).gte("created_at", desde),
      supabase.rpc("exness_ranking_spread", { p_mes: mes }),
      supabase.rpc("exness_ranking_spread", { p_mes: mesAnterior(mes) }),
    ]).then(([cl, co, a, b]) => {
      setTelefonos(Object.fromEntries((cl.data ?? []).map((c) => [c.id, c.telefono])));
      setContactos(co.data ?? []);
      const m = new Map<string, number>();
      for (const f of [...(a.data ?? []), ...(b.data ?? [])]) {
        if (f.cliente_id) m.set(f.cliente_id, Math.max(m.get(f.cliente_id) ?? 0, Number(f.reward_usd)));
      }
      setSpread(m);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Una fila por persona: si está cargada dos veces en Clientes comparte las mismas cuentas de Exness.
  const porCliente = new Map<string, ExnessCuentaCliente[]>();
  for (const c of cuentas) porCliente.set(c.cliente_id, [...(porCliente.get(c.cliente_id) ?? []), c]);
  const personas = new Map<string, Persona>();
  const esLaMisma = new Map<string, string>(); // ficha repetida → ficha que se muestra
  const vistas = new Map<string, string>();
  for (const [id, lista] of porCliente) {
    const clave = Array.from(new Set(lista.map((c) => c.cuenta))).sort().join(",");
    const otra = vistas.get(clave);
    if (otra) {
      esLaMisma.set(id, otra);
      if (!linkWhatsApp(telefonos[otra], "")) personas.get(otra)!.telefono = telefonos[id];
      continue;
    }
    vistas.set(clave, id);
    const ultima = lista.reduce<string | null>((u, c) => (c.ultima_operacion && (!u || c.ultima_operacion > u) ? c.ultima_operacion : u), null);
    personas.set(id, { id, nombre: lista[0].nombre, telefono: telefonos[id], ultima, saldo: lista[0].rango_saldo, ftd: !!lista[0].ftd });
  }

  function grupoDe(p: Persona): Grupo | null {
    if (!p.ftd) return null;
    const parado = !p.ultima || diasDesde(p.ultima) >= DIAS_PARADO;
    if (parado && p.saldo !== null && p.saldo <= 1) return "sin_saldo";
    if (!p.ultima) return "nunca";
    if (parado) return "parados";
    return (spread?.get(p.id) ?? 0) < SPREAD_POCO ? "poco" : null;
  }

  if (!spread) return <div className={`${CARD} text-[13px] text-ink-faint`}>Cargando…</div>;

  const primero = new Map<string, string>();
  const ultimo = new Map<string, string>();
  for (const x of contactos) {
    const c = { ...x, cliente_id: esLaMisma.get(x.cliente_id) ?? x.cliente_id };
    const dia = new Date(c.created_at).toLocaleDateString("en-CA");
    if (!primero.has(c.cliente_id) || dia < primero.get(c.cliente_id)!) primero.set(c.cliente_id, dia);
    if (!ultimo.has(c.cliente_id) || dia > ultimo.get(c.cliente_id)!) ultimo.set(c.cliente_id, dia);
  }
  const escritos = Array.from(primero.keys()).filter((id) => personas.has(id));
  const volvieron = escritos.filter((id) => (personas.get(id)!.ultima ?? "") > primero.get(id)!);

  const porGrupo = Object.fromEntries(ORDEN.map((g) => [g, [] as Persona[]])) as Record<Grupo, Persona[]>;
  for (const p of personas.values()) {
    const g = grupoDe(p);
    if (g) porGrupo[g].push(p);
  }
  // Primero los que no escribiste; entre ellos, los que pararon hace menos (son los más fáciles de recuperar).
  const lista = porGrupo[grupo].sort((a, b) => Number(ultimo.has(a.id)) - Number(ultimo.has(b.id)) || (b.ultima ?? "").localeCompare(a.ultima ?? ""));
  const plantilla = mensajes[grupo] ?? GRUPOS[grupo].mensaje;

  function editar(texto: string | null) {
    const nuevo = { ...mensajes };
    if (texto === null) delete nuevo[grupo];
    else nuevo[grupo] = texto;
    setMensajes(nuevo);
    try {
      localStorage.setItem(GUARDADO, JSON.stringify(nuevo));
    } catch {}
  }

  async function hecho(id: string) {
    const { error } = await supabase.from("cliente_contactos").insert({ owner_id: userId, cliente_id: id });
    if (error) return notify("No pudimos guardarlo.", "error");
    setContactos((c) => [...c, { cliente_id: id, created_at: new Date().toISOString() }]);
    notify("Anotado");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {ORDEN.map((g) => (
          <button key={g} type="button" onClick={() => setGrupo(g)} className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${grupo === g ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft"}`}>
            {GRUPOS[g].titulo} · <span className="num">{porGrupo[g].length}</span>
          </button>
        ))}
      </div>

      <div className={CARD}>
        <p className="mb-2 text-[12px] text-ink-faint">{GRUPOS[grupo].ayuda}</p>
        <textarea value={plantilla} onChange={(e) => editar(e.target.value)} rows={4} className="input w-full" aria-label="Mensaje para este grupo" />
        <p className="mt-1 text-[12px] text-ink-faint">
          Cambialo a tu manera: {"{nombre}"} se reemplaza solo. Queda guardado en este dispositivo.
          {mensajes[grupo] !== undefined && (
            <button type="button" onClick={() => editar(null)} className="ml-2 font-semibold text-accent">
              Volver al original
            </button>
          )}
        </p>
      </div>

      <div className={CARD}>
        <p className="mb-2 text-[13px]">
          En 30 días le escribiste a <b className="num">{escritos.length}</b> y <b className="num text-accent">{volvieron.length}</b> volvieron a operar después.
        </p>
        {lista.length === 0 ? (
          <p className="text-[13px] text-ink-faint">Nadie en este grupo.</p>
        ) : (
          lista.map((p) => {
            const escrito = ultimo.get(p.id);
            const wa = linkWhatsApp(p.telefono, plantilla.replaceAll("{nombre}", p.nombre.trim().split(/\s+/)[0]));
            return (
              <div key={p.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-2.5 ${escrito ? "opacity-60" : ""}`}>
                <div className="min-w-[160px] flex-1">
                  <Link href={`/dashboard/clientes/${p.id}`} className="text-[13px] font-semibold hover:text-accent">
                    {p.nombre}
                  </Link>
                  <div className="text-[12px] text-ink-faint">
                    {p.ultima ? `última operación hace ${diasDesde(p.ultima)} días` : "nunca operó"}
                    {escrito ? ` · le escribiste el ${fmtDate(escrito)}` : ""}
                  </div>
                </div>
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex flex-none items-center gap-1 px-3 py-1.5 text-[12px]">
                    <MessageCircle size={14} strokeWidth={2.2} /> WhatsApp
                  </a>
                ) : (
                  <Link href={`/dashboard/clientes?cliente=${p.id}`} className="btn-ghost flex-none text-[12px]">
                    Cargar teléfono
                  </Link>
                )}
                <button type="button" onClick={() => hecho(p.id)} className="btn-ghost inline-flex flex-none items-center gap-1 text-[12px]" aria-label={`Anotar que le escribiste a ${p.nombre}`}>
                  <Check size={14} strokeWidth={2.4} /> Ya le escribí
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
