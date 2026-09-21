"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { NIVELES, nivelForPuntos } from "@/lib/niveles";
import { useToast } from "@/components/toast-provider";
import { fireConfetti } from "@/lib/confetti";
import { playNotifSound } from "@/lib/sound";
import { vibrar } from "@/lib/haptics";

const CADA_MS = 2 * 60 * 1000;

/** Detecta cuando subís de nivel (comparando con el último que viste en este dispositivo) y lo festeja. */
export default function NivelUpWatcher({ userId }: { userId: string }) {
  const notify = useToast();
  const pathname = usePathname();
  const ultimo = useRef(0);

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
          vibrar("logro");
          playNotifSound();
          fireConfetti(2600);
          notify(`¡Subiste a ${actual.nombre}! ${actual.icon}`);
        }
      });
  }, [pathname, userId, notify]);

  return null;
}
