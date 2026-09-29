"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { pushSupported, subscribeToPush } from "@/lib/push";
import type { Notificacion } from "@/lib/database.types";
import { fmtDate } from "@/lib/utils";
import { Bell } from "lucide-react";
import Tooltip from "@/components/tooltip";
import { agruparNotificaciones, destinoNotificacion, enPestana, type PestanaNotif } from "@/lib/notif-destino";
import ScrollEdgeBlur from "@/components/scroll-edge-blur";

/** Agenda tipo Google Calendar / Calendario de la app: agrupa por Hoy / Ayer /
 * Esta semana / Antes, para distinguir lo nuevo de lo viejo de un vistazo. */
function bucketNotif(iso: string): string {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  const dias = Math.round((hoy.getTime() - d.getTime()) / (24 * 60 * 60 * 1000));
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  if (dias <= 7) return "Esta semana";
  return "Antes";
}

export default function NotificationBell({
  userId,
  notifs,
  onMarkRead,
  onMarkAllRead,
  align = "right",
}: {
  userId: string;
  notifs: Notificacion[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  /** "left" cuando el trigger está cerca del borde izquierdo de la ventana (sidebar de escritorio) — evita que el panel se corte contra el borde. */
  align?: "left" | "right";
}) {
  const supabase = createClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [activating, setActivating] = useState(false);
  const [pestana, setPestana] = useState<PestanaNotif>("todas");
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPermission(pushSupported() ? Notification.permission : "unsupported");
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  async function activarPush() {
    setActivating(true);
    const result = await subscribeToPush(supabase, userId);
    setPermission(result === "unsupported" ? "unsupported" : result);
    setActivating(false);
  }

  const unreadCount = notifs.filter((n) => !n.leido).length;
  const items = useMemo(() => agruparNotificaciones(notifs.filter((n) => enPestana(n.tipo, pestana))), [notifs, pestana]);
  const sinLeer = (p: PestanaNotif) => notifs.filter((n) => !n.leido && enPestana(n.tipo, p)).length;

  return (
    <div className="relative" ref={rootRef}>
      <Tooltip label="Notificaciones">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="icon-btn relative no-ripple"
          aria-label="Notificaciones"
        >
          <Bell size={16} strokeWidth={2} />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-danger px-[3px] text-[11px] font-bold text-accent-ink">
              <span className="absolute inset-0 animate-ping rounded-full bg-danger opacity-75" />
              <span className="relative">{unreadCount > 9 ? "9+" : unreadCount}</span>
            </span>
          )}
        </button>
      </Tooltip>

      {open && (
        <div
          className={`absolute top-[calc(100%+8px)] z-40 w-[320px] max-w-[86vw] rounded-xl border border-line bg-surface shadow-[var(--shadow-lift)] modal-panel ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
            <span className="text-[13px] font-semibold">Notificaciones</span>
            {unreadCount > 0 && (
              <button onClick={onMarkAllRead} className="text-[11px] font-semibold text-accent">
                Marcar todas leídas
              </button>
            )}
          </div>

          <div className="flex gap-1 border-b border-line px-2.5 py-2">
            {([["todas", "Todas"], ["equipo", "Equipo"], ["clientes", "Mis clientes"]] as [PestanaNotif, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPestana(id)}
                aria-pressed={pestana === id}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                  pestana === id ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-surface-2"
                }`}
              >
                {label}
                {sinLeer(id) > 0 && (
                  <span className="rounded-full bg-danger px-1.5 text-[11px] leading-[16px] text-accent-ink">{sinLeer(id)}</span>
                )}
              </button>
            ))}
          </div>

          {permission === "default" && (
            <div className="flex items-center justify-between gap-2 border-b border-line bg-accent-soft px-3.5 py-2.5">
              <span className="text-[12px] text-accent">Recibí avisos aunque no tengas la app abierta</span>
              <button
                onClick={activarPush}
                disabled={activating}
                className="flex-none whitespace-nowrap text-[12px] font-semibold text-accent underline"
              >
                {activating ? "Activando…" : "Activar"}
              </button>
            </div>
          )}
          {permission === "denied" && (
            <div className="border-b border-line bg-warn-soft px-3.5 py-2 text-[11px] text-warn">
              Bloqueaste las notificaciones del navegador para este sitio — para recibir avisos push
              habilitalas desde la configuración del sitio.
            </div>
          )}

          <div ref={scrollRef} className="max-h-[360px] overflow-y-auto">
            <ScrollEdgeBlur targetRef={scrollRef} />
            {items.length === 0 ? (
              <p className="p-4 text-center text-[13px] text-ink-faint">Sin notificaciones.</p>
            ) : (
              items.map((n, i) => {
                const bucket = bucketNotif(n.created_at);
                const mostrarBucket = i === 0 || bucketNotif(items[i - 1].created_at) !== bucket;
                return (
                  <div key={n.key}>
                    {mostrarBucket && (
                      <div className="bg-surface-2 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-faint">
                        {bucket}
                      </div>
                    )}
                    <button
                      onClick={() => {
                        n.ids.forEach((id) => onMarkRead(id));
                        setOpen(false);
                        router.push(destinoNotificacion(n).href);
                      }}
                      className={`separador-degrade-bottom block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-surface-2 ${
                        n.leido ? "" : "bg-accent-soft/40"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {!n.leido && <span className="h-1.5 w-1.5 flex-none rounded-full bg-accent" />}
                        <span className="text-[13px] font-semibold">{n.titulo}</span>
                      </div>
                      <div className="mt-0.5 text-[12px] text-ink-soft">{n.cuerpo}</div>
                      <div className="mt-1 text-[11px] text-ink-faint">
                        {n.tipo === "admin" && n.from_nombre ? `${n.from_nombre} · ` : ""}
                        {fmtDate(n.created_at.slice(0, 10))}
                        <span className="ml-1.5 font-semibold text-accent">· {destinoNotificacion(n).etiqueta} →</span>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
