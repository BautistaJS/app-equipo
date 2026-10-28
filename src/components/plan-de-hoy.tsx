"use client";

import { startTransition, useEffect, useRef, useState, ViewTransition } from "react";
import { ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { todayLocalISO } from "@/lib/utils";
import { EVENTO_DESAFIO } from "@/components/desafio-semanal";
import { fireConfetti } from "@/lib/confetti";
import { vibrar } from "@/lib/haptics";
import { useToast } from "@/components/toast-provider";

const AUTO_KEYS = new Set(["cliente_nuevo", "partner_nuevo"]);

export const PLAN_ITEMS = [
  { key: "cliente_nuevo", label: "Cargar un cliente nuevo", emoji: "📇" },
  { key: "partner_nuevo", label: "Sumar un partner nuevo a tu equipo", emoji: "🤝" },
  { key: "contenido", label: "Grabar contenido", emoji: "🎥" },
  { key: "reel", label: "Subir un reel", emoji: "🎬" },
  { key: "historias", label: "Subir historias/estados", emoji: "📱" },
  { key: "testimonios", label: "Testimonios en grupos de WhatsApp", emoji: "💬" },
  { key: "presentaciones", label: "Enviar presentaciones de negocio", emoji: "📤" },
  { key: "seguimiento", label: "Hacer seguimientos", emoji: "🔥" },
  { key: "estudio", label: "Estudiar al menos 30 minutos", emoji: "📚" },
  { key: "gimnasio", label: "Ir al gimnasio", emoji: "🏋️" },
] as const;
const ITEMS = PLAN_ITEMS;

/** Tareas clave: si pasan más de DIAS_AVISO días sin hacerlas, el plan avisa. */
const IMPORTANTES = new Set(["presentaciones", "seguimiento", "contenido", "reel", "testimonios", "historias"]);
const DIAS_AVISO = 2;
const VENTANA_DIAS = 60;

function isoDiasAtras(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function diasEntre(desdeISO: string, hastaISO: string) {
  const a = new Date(`${desdeISO}T00:00:00`).getTime();
  const b = new Date(`${hastaISO}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** Qué tareas del plan ya están hechas hoy (actividad_log + clientes + partners). */
export async function cargarPlanHoy(supabase: ReturnType<typeof createClient>, userId: string, hoy: string) {
  const [{ data: logs }, { count: clientesHoy }, { data: partners }] = await Promise.all([
    supabase.from("actividad_log").select("tipo").eq("owner_id", userId).eq("fecha", hoy),
    supabase.from("clientes").select("id", { count: "exact", head: true }).eq("owner_id", userId).eq("fecha", hoy),
    supabase.from("profiles").select("created_at").eq("referred_by", userId),
  ]);
  const set = new Set((logs ?? []).map((l) => l.tipo));
  if ((clientesHoy ?? 0) > 0) set.add("cliente_nuevo");
  if ((partners ?? []).some((p) => p.created_at.slice(0, 10) === hoy)) set.add("partner_nuevo");
  return set;
}

/** Plan de hoy: un puñado de tareas chicas y concretas, tildadas solas a partir de
 * lo que ya cargaste hoy (actividad_log + clientes) — sin checklist manual aparte. */
export default function PlanDeHoy() {
  const supabase = createClient();
  const notify = useToast();
  const hoy = todayLocalISO();
  const [userId, setUserId] = useState<string | null>(null);
  const [hechos, setHechos] = useState<Set<string>>(new Set());
  // Última fecha en que se hizo cada tarea importante (null = ninguna en la ventana).
  const [ultimas, setUltimas] = useState<Record<string, string | null> | null>(null);
  // Tildes optimistas todavía sin confirmar en la base: la recarga no los pisa.
  const pendientes = useRef<Set<string>>(new Set());
  // Plegado por defecto para no ocupar espacio en el inicio.
  const [abierto, setAbierto] = useState(false);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const [set, { data: recientes }] = await Promise.all([
      cargarPlanHoy(supabase, user.id, hoy),
      supabase
        .from("actividad_log")
        .select("tipo, fecha")
        .eq("owner_id", user.id)
        .in("tipo", Array.from(IMPORTANTES))
        .gte("fecha", isoDiasAtras(VENTANA_DIAS))
        .order("fecha", { ascending: false }),
    ]);
    pendientes.current.forEach((k) => set.add(k));
    setHechos(set);
    const ult: Record<string, string | null> = Object.fromEntries(Array.from(IMPORTANTES).map((k) => [k, null]));
    for (const r of recientes ?? []) {
      if (r.fecha && (ult[r.tipo] == null || r.fecha > ult[r.tipo]!)) ult[r.tipo] = r.fecha;
    }
    setUltimas(ult);
  }

  useEffect(() => {
    load();
    window.addEventListener(EVENTO_DESAFIO, load);
    window.addEventListener("focus", load);
    // Los links "#plan-de-hoy" (ej. "Ver plan de hoy") lo despliegan.
    const abrirPorLink = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('a[href="#plan-de-hoy"]')) setAbierto(true);
    };
    const abrirPorHash = () => location.hash === "#plan-de-hoy" && setAbierto(true);
    document.addEventListener("click", abrirPorLink);
    window.addEventListener("hashchange", abrirPorHash);
    abrirPorHash();
    return () => {
      window.removeEventListener(EVENTO_DESAFIO, load);
      window.removeEventListener("focus", load);
      document.removeEventListener("click", abrirPorLink);
      window.removeEventListener("hashchange", abrirPorHash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function marcar(key: string) {
    if (!userId || AUTO_KEYS.has(key) || hechos.has(key) || pendientes.current.has(key)) return;
    // Optimista: se tilda al instante (sin esperar la red) y se revierte si falla.
    pendientes.current.add(key);
    if (new Set([...hechos, ...pendientes.current]).size === ITEMS.length) {
      vibrar("exito");
      fireConfetti();
    } else {
      vibrar("toque");
    }
    startTransition(() => setHechos((prev) => new Set(prev).add(key)));
    const { error } = await supabase.from("actividad_log").insert({ owner_id: userId, tipo: key, cantidad: 1, fecha: hoy });
    pendientes.current.delete(key);
    if (error) {
      setHechos((prev) => {
        const rev = new Set(prev);
        rev.delete(key);
        return rev;
      });
      notify("No pudimos registrar. Probá de nuevo.", "error");
      return;
    }
    window.dispatchEvent(new Event(EVENTO_DESAFIO));
  }

  // Tareas importantes sin hacer hace más de DIAS_AVISO días (las de hoy ya hechas no cuentan).
  const atrasadas = ITEMS.filter((i) => IMPORTANTES.has(i.key) && ultimas && !hechos.has(i.key))
    .map((i) => {
      const ult = ultimas![i.key];
      return { item: i, dias: ult ? diasEntre(ult, hoy) : null };
    })
    .filter((x) => x.dias === null || x.dias > DIAS_AVISO);
  const diasDe = (key: string) => atrasadas.find((x) => x.item.key === key);

  const completadas = ITEMS.filter((i) => hechos.has(i.key)).length;

  return (
    <div id="plan-de-hoy" className="mb-5 scroll-mt-20 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-controls="plan-de-hoy-detalle"
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <h3 className="text-[15px] font-semibold">Tu plan de hoy</h3>
        <span className="flex items-center gap-2">
          {!abierto && atrasadas.length > 0 && (
            <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
              {atrasadas.length} atrasada{atrasadas.length === 1 ? "" : "s"}
            </span>
          )}
          <span className="num text-[13px] font-semibold text-accent">{completadas}/{ITEMS.length} completadas</span>
          <ChevronDown size={16} strokeWidth={2.2} className={`flex-none text-ink-faint transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div id="plan-de-hoy-detalle" hidden={!abierto} className="mt-3">
      {atrasadas.length > 0 && (
        <div className="mb-3 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[12.5px] leading-snug text-warn">
          <span className="font-semibold">Ojo, tareas clave atrasadas:</span>{" "}
          {atrasadas
            .map(({ item, dias }) => `${item.label.replace(/^Subir /, "").replace(/^Hacer /, "")} (${dias === null ? `+${VENTANA_DIAS} días` : `${dias} días`})`)
            .join(" · ")}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        {[...ITEMS].sort((x, y) => Number(hechos.has(x.key)) - Number(hechos.has(y.key))).map((item) => {
          const hecho = hechos.has(item.key);
          const esManual = !AUTO_KEYS.has(item.key);
          return (
            <ViewTransition key={item.key} name={`plan-${item.key}`} share="plan-item">
              <button
                type="button"
                disabled={hecho || !esManual}
                onClick={() => marcar(item.key)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors ${
                  hecho ? "border-line bg-success-soft/40 text-ink-soft" : "border-line hover:bg-surface-2"
                } ${esManual && !hecho ? "cursor-pointer" : "cursor-default"}`}
              >
                <span className={`plan-check ${hecho ? "is-on" : ""}`} aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                </span>
                <span className="flex-none">{item.emoji}</span>
                <span className={`plan-label flex-1 font-medium ${hecho ? "is-done" : ""}`}>{item.label}</span>
                {!hecho && diasDe(item.key) && (
                  <span className="flex-none rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                    {diasDe(item.key)!.dias === null ? `+${VENTANA_DIAS} días` : `hace ${diasDe(item.key)!.dias} días`}
                  </span>
                )}
              </button>
            </ViewTransition>
          );
        })}
      </div>
      {completadas === ITEMS.length ? (
        <p className="mt-3 text-[12px] font-semibold text-success">🎉 Completaste tu plan de hoy — eso también suma a tu racha y tus puntos.</p>
      ) : (
        <p className="mt-3 text-[12px] text-ink-faint">Cada tarea suma a tu racha y a tus puntos del mes.</p>
      )}
      </div>
    </div>
  );
}
