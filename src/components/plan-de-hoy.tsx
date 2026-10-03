"use client";

import { startTransition, useEffect, useState, ViewTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { todayLocalISO } from "@/lib/utils";
import { EVENTO_DESAFIO } from "@/components/desafio-semanal";
import { fireConfetti } from "@/lib/confetti";
import { vibrar } from "@/lib/haptics";
import { useToast } from "@/components/toast-provider";
import {
  BookOpen,
  Check,
  Clapperboard,
  Dumbbell,
  Handshake,
  MessageSquareQuote,
  PhoneForwarded,
  Send,
  Smartphone,
  UserPlus,
  Video,
  type LucideIcon,
} from "lucide-react";

const ICONO_PLAN: Record<string, LucideIcon> = {
  cliente_nuevo: UserPlus,
  partner_nuevo: Handshake,
  contenido: Video,
  reel: Clapperboard,
  historias: Smartphone,
  testimonios: MessageSquareQuote,
  presentaciones: Send,
  seguimiento: PhoneForwarded,
  estudio: BookOpen,
  gimnasio: Dumbbell,
};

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
  const [cargando, setCargando] = useState<string | null>(null);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const set = await cargarPlanHoy(supabase, user.id, hoy);
    setHechos(set);
  }

  useEffect(() => {
    load();
    window.addEventListener(EVENTO_DESAFIO, load);
    window.addEventListener("focus", load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function marcar(key: string) {
    if (!userId || AUTO_KEYS.has(key) || hechos.has(key)) return;
    setCargando(key);
    const { error } = await supabase.from("actividad_log").insert({ owner_id: userId, tipo: key, cantidad: 1, fecha: hoy });
    setCargando(null);
    if (error) {
      notify("No pudimos registrar. Probá de nuevo.", "error");
      return;
    }
    const next = new Set(hechos);
    next.add(key);
    if (next.size === ITEMS.length) {
      vibrar("exito");
      fireConfetti();
    } else {
      vibrar("toque");
    }
    startTransition(() => setHechos(next));
    window.dispatchEvent(new Event(EVENTO_DESAFIO));
  }

  const completadas = ITEMS.filter((i) => hechos.has(i.key)).length;

  return (
    <div id="plan-de-hoy" className="mb-5 scroll-mt-20 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="flex items-center justify-between">
        <h3 className="text-[16px] font-semibold">Tu plan de hoy</h3>
        <span className="num text-[13px] font-semibold text-accent">
          {completadas}/{ITEMS.length}
        </span>
      </div>
      <div className="sectores" role="progressbar" aria-valuemin={0} aria-valuemax={ITEMS.length} aria-valuenow={completadas} aria-label="Tareas completadas hoy">
        {ITEMS.map((item, i) => (
          <span key={item.key} className={`sector ${hechos.has(item.key) ? "is-on" : ""}`} style={{ transitionDelay: `${i * 25}ms` }} />
        ))}
      </div>
      <div className="flex flex-col">
        {[...ITEMS].sort((x, y) => Number(hechos.has(x.key)) - Number(hechos.has(y.key))).map((item) => {
          const hecho = hechos.has(item.key);
          const esManual = !AUTO_KEYS.has(item.key);
          const Icono = ICONO_PLAN[item.key] ?? Check;
          return (
            <ViewTransition key={item.key} name={`plan-${item.key}`} share="plan-item">
              <button
                type="button"
                disabled={hecho || !esManual || cargando === item.key}
                onClick={() => marcar(item.key)}
                className={`plan-fila ${hecho ? "is-done" : ""} ${esManual && !hecho ? "cursor-pointer" : "cursor-default"}`}
              >
                <span className="plan-ico" aria-hidden="true">
                  <Icono size={16} strokeWidth={2} />
                </span>
                <span className={`plan-label flex-1 font-medium ${hecho ? "is-done" : ""}`}>{item.label}</span>
                <span className={`plan-check ${hecho ? "is-on" : ""}`} aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                </span>
              </button>
            </ViewTransition>
          );
        })}
      </div>
      {completadas === ITEMS.length ? (
        <p className="mt-3 text-[12px] font-semibold text-success">Completaste tu plan de hoy. Eso también suma a tu racha y tus puntos.</p>
      ) : (
        <p className="mt-3 text-[12px] text-ink-faint">Cada tarea suma a tu racha y a tus puntos del mes.</p>
      )}
    </div>
  );
}
