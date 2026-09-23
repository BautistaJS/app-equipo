"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Notificacion } from "@/lib/database.types";
import { playCalificado, playNotifSound } from "@/lib/sound";
import { destinoNotificacion } from "@/lib/notif-destino";

const AUTO_DISMISS_MS = 7000;
const SALIDA_MS = 180;

type NotifItem = Notificacion & { closing?: boolean };

/**
 * Escucha nuevas notificaciones en tiempo real (Supabase Realtime) y las
 * muestra como un banner deslizante mientras el usuario está usando la app
 * — sin esto, solo se enterarían al abrir la campanita o vía push nativo.
 */
export default function LiveNotificationToast({
  userId,
  onNew,
}: {
  userId: string;
  onNew: (n: Notificacion) => void;
}) {
  const router = useRouter();
  const [queue, setQueue] = useState<NotifItem[]>([]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notificaciones-live-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notificaciones", filter: `owner_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as Notificacion;
          onNew(n);
          if (n.titulo.includes("CALIFICADO")) playCalificado();
          else playNotifSound();
          setQueue((prev) => [...prev, n]);
          setTimeout(() => dismiss(n.id), AUTO_DISMISS_MS);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  function dismiss(id: string) {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, closing: true } : q)));
    setTimeout(() => {
      setQueue((prev) => prev.filter((q) => q.id !== id));
    }, SALIDA_MS);
  }

  if (queue.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[65] flex flex-col items-center gap-2 px-4 md:left-auto md:right-4 md:items-end">
      {queue.map((n) => (
        <div
          key={n.id}
          className={`pointer-events-auto flex w-full max-w-[340px] items-start gap-2.5 rounded-xl border border-line bg-surface p-3.5 shadow-[var(--shadow-lift)] ${
            n.closing ? "toast-exit" : "animate-slide-in-right"
          }`}
        >
          <span className="mt-0.5 flex-none text-[15px]">🔔</span>
          <button
            type="button"
            onClick={() => {
              dismiss(n.id);
              router.push(destinoNotificacion(n).href);
            }}
            className="min-w-0 flex-1 text-left"
          >
            <div className="text-[13px] font-semibold">{n.titulo}</div>
            <p className="mt-0.5 line-clamp-3 text-[12px] text-ink-soft">{n.cuerpo}</p>
            <span className="mt-1 inline-block text-[11px] font-semibold text-accent">{destinoNotificacion(n).etiqueta} →</span>
          </button>
          <button
            onClick={() => dismiss(n.id)}
            className="flex-none text-[13px] text-ink-faint hover:text-ink"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
