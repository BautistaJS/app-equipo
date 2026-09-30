"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { onCalificadoCelebration, onCelebration, onPuntosRegaloCelebration } from "@/lib/celebrations";
import { fireConfetti } from "@/lib/confetti";
import { playCalificado, playNotifSound } from "@/lib/sound";
import { vibrar } from "@/lib/haptics";

const CADA_MS = 2 * 60 * 1000;

type Logro = { emoji: string; titulo: string; cuerpo: string; puntos: number; dorado: boolean } | null;

/** Pantalla completa (como la de subir de nivel) para los otros momentos que también
 * merecen festejo grande: cliente nuevo, cliente calificado, alguien que se sumó a tu red. */
export default function LogroGrande({ userId }: { userId: string }) {
  const pathname = usePathname();
  const ultimoRef = useRef(0);
  const [logro, setLogro] = useState<Logro>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const offs = [
      onCelebration(({ clienteNombre, ownerId }) => {
        if (ownerId !== userId) return;
        setLogro({ emoji: "🥳", titulo: "¡Cliente nuevo!", cuerpo: `Sumaste a ${clienteNombre} a tu cartera.`, puntos: 2, dorado: false });
        vibrar("logro");
        playNotifSound();
        fireConfetti(2200);
      }),
      onCalificadoCelebration(({ clienteNombre, ownerId }) => {
        if (ownerId !== userId) return;
        setLogro({ emoji: "🏅", titulo: "¡Nuevo calificado!", cuerpo: `${clienteNombre} quedó calificado — a festejar.`, puntos: 10, dorado: true });
        vibrar("logro");
        playCalificado();
        fireConfetti(3200);
      }),
      onPuntosRegaloCelebration(({ puntos, mensaje, ownerId }) => {
        if (ownerId !== userId || puntos <= 0) return;
        setLogro({
          emoji: "🎁",
          titulo: "¡Te regalaron puntos!",
          cuerpo: mensaje || "Un admin te dio puntos para el ranking.",
          puntos,
          dorado: true,
        });
        vibrar("logro");
        playCalificado();
        fireConfetti(2600);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [userId]);

  useEffect(() => {
    const ahora = Date.now();
    if (ahora - ultimoRef.current < CADA_MS) return;
    ultimoRef.current = ahora;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("profiles")
        .select("id, nombre, created_at")
        .eq("referred_by", userId)
        .order("created_at", { ascending: false })
        .limit(1);
      const ultimo = data?.[0];
      if (!ultimo) return;
      const clave = `referido_visto_${userId}`;
      let visto: string | null = null;
      try {
        visto = window.localStorage.getItem(clave);
      } catch {
        return;
      }
      if (visto === ultimo.id) return;
      try {
        window.localStorage.setItem(clave, ultimo.id);
      } catch {}
      if (visto === null) return; // primera vez en este dispositivo: solo guarda la referencia, no festeja en retroactivo
      setLogro({ emoji: "🌟", titulo: "¡Nuevo referido!", cuerpo: `${ultimo.nombre} se registró bajo tu red.`, puntos: 3, dorado: false });
      vibrar("logro");
      playNotifSound();
      fireConfetti(2200);
    })();
  }, [pathname, userId]);

  function cerrar() {
    setClosing(true);
    setTimeout(() => {
      setLogro(null);
      setClosing(false);
    }, 180);
  }

  async function compartir() {
    if (!logro) return;
    const url = `/api/og/logro?emoji=${encodeURIComponent(logro.emoji)}&titulo=${encodeURIComponent(logro.titulo)}&texto=${encodeURIComponent(logro.cuerpo)}&dorado=${logro.dorado ? "1" : "0"}`;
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
      // si falla, el logro ya quedó registrado igual
    }
  }

  if (!logro || typeof document === "undefined") return null;
  const color = logro.dorado ? "var(--gold)" : "var(--accent)";

  return createPortal(
    <div
      data-closing={closing || undefined}
      className="modal-backdrop fixed inset-0 z-[76] flex items-center justify-center overflow-y-auto p-5"
      style={{ background: `radial-gradient(circle at 50% 38%, color-mix(in srgb, ${color} 42%, #05080a) 0%, #05080a 72%)` }}
      role="dialog"
      aria-label={logro.titulo}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <span className="page-sweep-glow" style={{ animationDuration: "900ms" }} />
      </div>
      <div className="nivel-up-card flex w-full max-w-[380px] flex-col items-center text-center text-white">
        <div className="mb-4 text-[96px] leading-none">{logro.emoji}</div>
        <h2 className="font-display text-[32px] font-bold leading-tight" style={{ color }}>
          {logro.titulo}
        </h2>
        <p className="mt-2 text-[14px] opacity-85">{logro.cuerpo}</p>
        <div className="mt-4 rounded-full bg-white/10 px-4 py-1.5 text-[14px] font-bold" style={{ color }}>
          +{logro.puntos} puntos
        </div>
        <button type="button" onClick={compartir} className="btn-ghost mt-5 w-full border-white/25 text-white hover:bg-white/10">
          Compartir logro
        </button>
        <button type="button" onClick={cerrar} className="btn-primary mt-2.5 w-full" style={{ background: color, color: "#0a0a0a" }}>
          Seguir
        </button>
      </div>
    </div>,
    document.body,
  );
}
