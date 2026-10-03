"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { todayLocalISO } from "@/lib/utils";
import { EVENTO_DESAFIO } from "@/components/desafio-semanal";
import { PLAN_ITEMS, cargarPlanHoy } from "@/components/plan-de-hoy";

type Objetivo = { pct: number; detalle: string } | null;

const COLORES = { plan: "var(--accent)", objetivo: "var(--brand-2)", racha: "var(--gold)" };

function Anillo({ r, pct, color, listo }: { r: number; pct: number; color: string; listo: boolean }) {
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <>
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeOpacity="0.16" strokeWidth="8" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={listo ? c * (1 - p) : c}
        transform="rotate(-90 50 50)"
        style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.16, 1, 0.3, 1)" }}
      />
    </>
  );
}

/** Tres anillos concéntricos (estilo Apple Fitness): Plan de hoy, Objetivo del mes y Racha. */
export default function AnillosHoy({
  userId,
  racha,
  siguienteHito,
  objetivo,
  abierto,
  onToggle,
}: {
  userId: string;
  racha: number;
  siguienteHito: number | null;
  objetivo: Objetivo;
  abierto: boolean;
  onToggle: () => void;
}) {
  const supabase = createClient();
  const [hechos, setHechos] = useState(0);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    async function load() {
      const set = await cargarPlanHoy(supabase, userId, todayLocalISO());
      setHechos(PLAN_ITEMS.filter((i) => set.has(i.key)).length);
    }
    load();
    window.addEventListener(EVENTO_DESAFIO, load);
    window.addEventListener("focus", load);
    const raf = requestAnimationFrame(() => setListo(true));
    return () => {
      window.removeEventListener(EVENTO_DESAFIO, load);
      window.removeEventListener("focus", load);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const pctPlan = hechos / PLAN_ITEMS.length;
  const pctRacha = siguienteHito ? racha / siguienteHito : 1;

  return (
    <div className="flex items-center gap-3.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierto}
        aria-label="Ver detalle de la racha"
        className="flex-none rounded-full transition hover:opacity-85"
      >
        <svg viewBox="0 0 100 100" width="92" height="92" role="img" aria-label="Plan de hoy, objetivo del mes y racha">
          <Anillo r={42} pct={pctPlan} color={COLORES.plan} listo={listo} />
          <Anillo r={31} pct={objetivo ? objetivo.pct / 100 : 0} color={COLORES.objetivo} listo={listo} />
          <Anillo r={20} pct={pctRacha} color={COLORES.racha} listo={listo} />
          <text x="50" y="56" textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--ink)" style={{ fontFamily: "var(--font-geist-mono), monospace" }}>{racha}</text>
        </svg>
      </button>
      <div className="flex min-w-0 flex-col gap-1 text-[12px] leading-tight">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 flex-none rounded-[2px]" style={{ background: COLORES.plan }} />
          <span className="text-ink-faint">Plan de hoy</span>
          <span className="num num-enfoca font-semibold">{hechos}/{PLAN_ITEMS.length}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 flex-none rounded-[2px]" style={{ background: COLORES.objetivo }} />
          <span className="text-ink-faint">Objetivo</span>
          {objetivo ? (
            <span className="num num-enfoca font-semibold" title={objetivo.detalle}>{Math.round(objetivo.pct)}%</span>
          ) : (
            <Link href="/dashboard/perfil?ir=meta" className="font-semibold text-accent">Definirlo →</Link>
          )}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 flex-none rounded-[2px]" style={{ background: COLORES.racha }} />
          <span className="text-ink-faint">Racha</span>
          <span className="num num-enfoca font-semibold">{racha} día{racha === 1 ? "" : "s"}</span>
        </span>
        {objetivo && <span className="text-[11px] text-ink-faint">{objetivo.detalle}</span>}
      </div>
    </div>
  );
}
