"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fireConfetti } from "@/lib/confetti";
import { playCierreMes } from "@/lib/sound";
import { vibrar } from "@/lib/haptics";
import { currentMonthKey, monthLabel } from "@/lib/utils";

const FRASES = [
  "Mes nuevo, oportunidades nuevas. Arrancá con todo.",
  "Lo que sembraste el mes pasado, ahora se cosecha.",
  "Cada mes es una chance de superar al anterior.",
  "La constancia de ayer es el resultado de hoy — seguí así.",
  "Un mes más para acercarte a la versión de vos que te propusiste ser.",
  "No importa cómo cerró el mes pasado: este arranca en cero para todos.",
  "Tu mejor mes todavía no pasó.",
  "Disciplina hoy, resultados mañana. Vamos por este mes.",
  "Nadie recuerda un mes cómodo. Hacé que este valga la pena.",
  "Repetí lo que funcionó, corregí lo que no. Así se crece.",
];

/** Aviso de cambio de mes: al abrir la app y detectar que el mes cambió desde la
 * última vez (una vez por dispositivo), festeja a pantalla completa con una frase
 * motivadora — mismo lenguaje visual que LogroGrande/NivelUpWatcher. La primerísima
 * vez que alguien abre la app no festeja nada, solo guarda el mes de referencia
 * (no hay "mes anterior" real con el que compararse todavía). */
export default function CambioMesWatcher({ userId }: { userId: string }) {
  const [mes, setMes] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [frase] = useState(() => FRASES[Math.floor(Math.random() * FRASES.length)]);

  useEffect(() => {
    const actual = currentMonthKey();
    const clave = `mes_visto_${userId}`;
    let visto: string | null = null;
    try {
      visto = window.localStorage.getItem(clave);
      window.localStorage.setItem(clave, actual);
    } catch {
      return;
    }
    // Comparación por texto (no solo "distinto"): con formato YYYY-MM ordena
    // cronológicamente. Si `visto` quedó mal guardado por el bug de huso horario
    // (ver currentMonthKey) y apunta a un mes futuro, esto evita festejar "hacia atrás".
    if (visto === null || visto >= actual) return;
    setMes(actual);
    vibrar("logro");
    playCierreMes();
    fireConfetti(2600);
  }, [userId]);

  function cerrar() {
    setClosing(true);
    setTimeout(() => {
      setMes(null);
      setClosing(false);
    }, 180);
  }

  if (!mes || typeof document === "undefined") return null;
  const mesLabelCap = monthLabel(mes).replace(/^./, (c) => c.toUpperCase());

  return createPortal(
    <div
      data-closing={closing || undefined}
      className="modal-backdrop fixed inset-0 z-[77] flex items-center justify-center overflow-y-auto p-5"
      style={{ background: "radial-gradient(circle at 50% 38%, color-mix(in srgb, var(--accent) 42%, #05080a) 0%, #05080a 72%)" }}
      role="dialog"
      aria-label={`Llegó ${monthLabel(mes)}`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <span className="page-sweep-glow" style={{ animationDuration: "900ms" }} />
      </div>
      <div className="nivel-up-card flex w-full max-w-[380px] flex-col items-center text-center text-white">
        <div className="mb-3 text-[64px] leading-none">📅</div>
        <div className="text-[12px] font-semibold uppercase tracking-[0.2em] opacity-75">Nuevo mes</div>
        <h2 className="mt-1 font-display text-[32px] font-bold leading-tight" style={{ color: "var(--accent)" }}>
          {mesLabelCap}
        </h2>
        <p className="mt-3 text-[15px] italic leading-relaxed opacity-90">&ldquo;{frase}&rdquo;</p>
        <button
          type="button"
          onClick={cerrar}
          className="btn-primary mt-6 w-full"
          style={{ background: "var(--accent)", color: "#0a0a0a" }}
        >
          Vamos con todo
        </button>
      </div>
    </div>,
    document.body,
  );
}
