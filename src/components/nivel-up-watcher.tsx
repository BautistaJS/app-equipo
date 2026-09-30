"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { NIVELES, nivelEstilo, nivelForPuntos, type Nivel } from "@/lib/niveles";
import NivelEmblem from "@/components/nivel-emblem";
import { fireConfetti } from "@/lib/confetti";
import { playNivel } from "@/lib/sound";
import { vibrar } from "@/lib/haptics";
import { celebrarSubidaNivel } from "@/lib/celebrations";

const CADA_MS = 2 * 60 * 1000;

function desbloqueos(n: Nivel) {
  const est = nivelEstilo(n);
  return [
    `Marco de avatar ${n.nombre}${est?.brillo ? " con brillo" : ""}`,
    "Portada de perfil con degradé de tu nivel",
    "Tus tarjetas se tiñen con el color de tu nivel",
    n.nombre === "Diamante" ? "El nivel más alto: sos referente del equipo" : "Más cerca del siguiente nivel",
  ];
}

/** Detecta cuando subís de nivel (comparando con el último que viste en este dispositivo) y lo festeja a pantalla completa. */
export default function NivelUpWatcher({ userId }: { userId: string }) {
  const pathname = usePathname();
  const ultimo = useRef(0);
  const [nivel, setNivel] = useState<Nivel | null>(null);
  const [closing, setClosing] = useState(false);

  function cerrar() {
    setClosing(true);
    setTimeout(() => {
      setNivel(null);
      setClosing(false);
    }, 180);
  }

  async function compartir() {
    if (!nivel) return;
    const url = `/api/og/logro?emoji=${encodeURIComponent(nivel.icon)}&titulo=${encodeURIComponent(`¡Subiste a ${nivel.nombre}!`)}&texto=${encodeURIComponent("Tu constancia se nota.")}&dorado=1`;
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const file = new File([blob], "logro-next-level.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "NEXT LEVEL" });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "logro-next-level.png";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      // si falla, la subida de nivel ya quedó registrada igual
    }
  }

  useEffect(() => {
    const ahora = new Date().getTime();
    if (ahora - ultimo.current < CADA_MS) return;
    ultimo.current = ahora;
    createClient()
      .rpc("team_puntos")
      .then(({ data }) => {
        const mio = data?.find((r) => r.member_id === userId);
        if (!mio) return;
        const actual = nivelForPuntos(mio.puntos).actual;
        const idx = NIVELES.findIndex((n) => n.nombre === actual.nombre);
        const clave = `nivel_idx_${userId}`;
        let previo: number | null = null;
        try {
          const v = localStorage.getItem(clave);
          previo = v == null ? null : Number(v);
          localStorage.setItem(clave, String(idx));
        } catch {}
        if (previo != null && idx > previo) {
          setNivel(actual);
          vibrar("logro");
          playNivel();
          fireConfetti(3200);
          celebrarSubidaNivel(mio.nombre, actual.nombre, actual.icon);
        }
      });
  }, [pathname, userId]);

  if (!nivel || typeof document === "undefined") return null;
  const est = nivelEstilo(nivel);
  const color = est?.color ?? "var(--accent)";

  return createPortal(
    <div
      data-closing={closing || undefined}
      className="modal-backdrop fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto p-5"
      style={{
        background: `radial-gradient(circle at 50% 38%, color-mix(in srgb, ${color} 42%, #05080a) 0%, #05080a 72%)`,
      }}
      role="dialog"
      aria-label={`Subiste a ${nivel.nombre}`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <span className="page-sweep-glow" style={{ animationDuration: "900ms" }} />
      </div>
      <div className="nivel-up-card flex w-full max-w-[380px] flex-col items-center text-center text-white">
        <div className="relative mb-5 flex h-44 w-44 items-center justify-center">
          <span className="nivel-up-rayos" style={{ ["--c" as string]: color }} />
          <span className="nivel-up-emblema">
            <NivelEmblem nombre={nivel.nombre} size={132} />
          </span>
        </div>
        <div className="text-[12px] font-semibold uppercase tracking-[0.2em] opacity-75">Subiste de nivel</div>
        <h2 className="mt-1 font-display text-[40px] font-bold leading-tight" style={{ color }}>
          {nivel.nombre}
        </h2>
        <p className="mt-1 text-[13px] opacity-80">Tu constancia se nota. Esto es lo que desbloqueaste:</p>
        <ul className="mt-4 flex w-full flex-col gap-2 text-left">
          {desbloqueos(nivel).map((t) => (
            <li key={t} className="flex items-center gap-2.5 rounded-lg bg-white/10 px-3 py-2 text-[13px]">
              <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full text-[11px] font-bold text-black" style={{ background: color }}>
                ✓
              </span>
              {t}
            </li>
          ))}
        </ul>
        <button type="button" onClick={compartir} className="btn-ghost mt-5 w-full border-white/25 text-white hover:bg-white/10">
          Compartir logro
        </button>
        <button type="button" onClick={cerrar} className="btn-primary mt-2.5 w-full" style={{ background: color, color: "#0a0a0a" }}>
          ¡Vamos por más!
        </button>
      </div>
    </div>,
    document.body,
  );
}
