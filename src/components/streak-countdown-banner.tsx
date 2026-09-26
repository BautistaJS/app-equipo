"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { computeStreak, todayLocalISO } from "@/lib/utils";
import RelojArena from "@/components/reloj-arena";

const HORA_DESDE = 19; // a partir de esta hora local, si no cargaste nada, se muestra el aviso

function horasYMinRestantes() {
  const ahora = new Date();
  const medianoche = new Date(ahora);
  medianoche.setHours(24, 0, 0, 0);
  const diffMs = medianoche.getTime() - ahora.getTime();
  const h = Math.floor(diffMs / (1000 * 60 * 60));
  const m = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return { h, m };
}

/** % transcurrido de la ventana de aviso (desde HORA_DESDE hasta medianoche) — 0 recién empieza, 1 sin tiempo. */
function pctTranscurrido() {
  const ahora = new Date();
  const inicio = new Date(ahora);
  inicio.setHours(HORA_DESDE, 0, 0, 0);
  const medianoche = new Date(ahora);
  medianoche.setHours(24, 0, 0, 0);
  const total = medianoche.getTime() - inicio.getTime();
  const pasado = ahora.getTime() - inicio.getTime();
  return total > 0 ? pasado / total : 1;
}

/** Aviso persistente (no push) cuando faltan pocas horas y todavía no cargaste actividad hoy. */
export default function StreakCountdownBanner() {
  const supabase = createClient();
  const [streak, setStreak] = useState(0);
  const [cargoHoy, setCargoHoy] = useState(true);
  const [hora, setHora] = useState(new Date().getHours());
  const [restante, setRestante] = useState(horasYMinRestantes());
  const [ready, setReady] = useState(false);
  const [expandido, setExpandido] = useState(false);

  useEffect(() => {
    let cancelado = false;
    async function check() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelado) return;
      const { data: activity } = await supabase.rpc("team_activity_summary");
      if (cancelado) return;
      const misFechas = (activity ?? []).filter((a) => a.member_id === user.id).map((a) => a.activity_date);
      setStreak(computeStreak(misFechas));
      setCargoHoy(misFechas.includes(todayLocalISO()));
      setReady(true);
    }
    check();
    const iv = setInterval(() => {
      setHora(new Date().getHours());
      setRestante(horasYMinRestantes());
    }, 60000);
    return () => {
      cancelado = true;
      clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = ready && !cargoHoy && streak > 0 && hora >= HORA_DESDE;

  // Como la Dynamic Island: al aparecer se expande sola unos segundos y después se contrae a una píldora.
  useEffect(() => {
    if (!visible) return;
    const abrir = setTimeout(() => setExpandido(true), 400);
    const cerrar = setTimeout(() => setExpandido(false), 6500);
    return () => {
      clearTimeout(abrir);
      clearTimeout(cerrar);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(66px+env(safe-area-inset-bottom))] z-[54] flex justify-center px-3 md:bottom-4">
      <button
        type="button"
        onClick={() => setExpandido((v) => !v)}
        aria-expanded={expandido}
        className="pointer-events-auto flex items-center gap-2 overflow-hidden rounded-full border border-warn/40 bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn shadow-[var(--shadow-lift)] transition-[max-width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ maxWidth: expandido ? "min(100%, 560px)" : "132px" }}
      >
        <RelojArena pct={pctTranscurrido()} />
        {expandido ? (
          <span className="text-left leading-snug">
            Te quedan {restante.h}h {restante.m}min para no perder tu racha de {streak} día{streak === 1 ? "" : "s"} — cargá
            algo hoy.
          </span>
        ) : (
          <span className="num whitespace-nowrap">
            {restante.h}h {restante.m}m
          </span>
        )}
      </button>
    </div>
  );
}
