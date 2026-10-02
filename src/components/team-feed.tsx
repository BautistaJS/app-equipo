"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { EventoEquipo, EventoReaccion } from "@/lib/database.types";
import EmptyState from "@/components/empty-state";
import { aplaudirA } from "@/lib/celebrations";
import ScrollEdgeBlur from "@/components/scroll-edge-blur";

const TIPO_ICON: Record<EventoEquipo["tipo"], string> = {
  cliente_nuevo: "🎉",
  cliente_calificado: "🏅",
  nivel_subida: "⭐",
  racha_record: "🏆",
  insignia: "🏅",
};

const REACCION_EMOJIS = ["🔥", "👏"];

function tiempoRelativo(iso: string) {
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diffMin < 1) return "recién";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `hace ${diffH}h`;
  return `hace ${Math.floor(diffH / 24)}d`;
}

/** Feed de logros del equipo (cliente nuevo, récord de racha, insignia) con reacciones. */
export default function TeamFeed({ meId }: { meId: string }) {
  const supabase = createClient();
  const [eventos, setEventos] = useState<EventoEquipo[]>([]);
  const [reacciones, setReacciones] = useState<EventoReaccion[]>([]);
  const [loading, setLoading] = useState(true);
  const [nuevoId, setNuevoId] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // "hace 2 min" quedaba congelado así hasta el próximo evento en vivo — con esto
  // se recalcula solo cada 30s mientras la pantalla sigue abierta.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  async function load() {
    const [{ data: ev }, { data: reacc }] = await Promise.all([
      supabase.from("eventos_equipo").select("*").order("created_at", { ascending: false }).limit(20),
      supabase.from("evento_reacciones").select("*"),
    ]);
    setEventos(ev ?? []);
    setReacciones(reacc ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase
      .channel("eventos_equipo_changes")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "eventos_equipo" }, (payload) => {
        load();
        const id = (payload.new as EventoEquipo | undefined)?.id;
        if (id) {
          setNuevoId(id);
          setTimeout(() => setNuevoId((cur) => (cur === id ? null : cur)), 1500);
        }
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleReaccion(eventoId: string, emoji: string) {
    const mia = reacciones.find((r) => r.evento_id === eventoId && r.owner_id === meId && r.emoji === emoji);
    if (mia) {
      setReacciones((prev) => prev.filter((r) => r !== mia));
      await supabase.from("evento_reacciones").delete().eq("evento_id", eventoId).eq("owner_id", meId).eq("emoji", emoji);
    } else {
      const nueva = { evento_id: eventoId, owner_id: meId, emoji, created_at: new Date().toISOString() };
      setReacciones((prev) => [...prev, nueva]);
      await supabase.from("evento_reacciones").insert({ evento_id: eventoId, owner_id: meId, emoji });
      const ev = eventos.find((e) => e.id === eventoId);
      if (ev?.actor_id && ev.actor_id !== meId && (emoji === "👏" || emoji === "🔥")) {
        aplaudirA(ev.actor_id, emoji, `${ev.titulo}: ${ev.cuerpo}`);
      }
    }
  }

  if (loading) return null;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="border-b border-line p-[18px]">
        <h3 className="text-[15px] font-semibold">Feed de logros</h3>
        <div className="mt-0.5 text-[12px] text-ink-soft">
          Clientes nuevos, calificados, subidas de nivel, récords de racha e insignias — aplaudí al que quieras y le llega el aviso
        </div>
      </div>
      <div ref={scrollRef} className="max-h-[380px] overflow-y-auto">
        <ScrollEdgeBlur targetRef={scrollRef} />
        {eventos.length === 0 ? (
          <EmptyState variant="inbox" title="Todavía no hay logros para mostrar" />
        ) : (
          eventos.map((ev, i) => (
            <div
              key={ev.id}
              className={`flex items-start gap-2.5 p-[18px] ${i === 0 ? "" : "border-t border-line"} ${ev.id === nuevoId ? "tarjeta-flash" : ""}`}
            >
              <span className="text-[18px]">{TIPO_ICON[ev.tipo]}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold">{ev.titulo}</span>
                  <span className="flex-none text-[11px] text-ink-faint">{tiempoRelativo(ev.created_at)}</span>
                </div>
                <p className="text-[13px] text-ink-soft">{ev.cuerpo}</p>
                <div className="mt-1.5 flex items-center gap-1">
                  {REACCION_EMOJIS.map((emoji) => {
                    const delEvento = reacciones.filter((r) => r.evento_id === ev.id && r.emoji === emoji);
                    const mia = delEvento.some((r) => r.owner_id === meId);
                    return (
                      <button
                        key={emoji}
                        onClick={() => toggleReaccion(ev.id, emoji)}
                        className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          mia ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-faint hover:bg-surface-2"
                        }`}
                      >
                        {emoji} {delEvento.length > 0 && delEvento.length}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
