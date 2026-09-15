"use client";

import { useEffect, useRef, useState } from "react";
import type { Notificacion } from "@/lib/database.types";
import { fmtDate } from "@/lib/utils";

export default function NotificationBell({
  notifs,
  onMarkRead,
  onMarkAllRead,
}: {
  notifs: Notificacion[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const unreadCount = notifs.filter((n) => !n.leido).length;

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="icon-btn relative"
        aria-label="Notificaciones"
        title="Notificaciones"
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-danger px-[3px] text-[9px] font-bold text-accent-ink">
            <span className="absolute inset-0 animate-ping rounded-full bg-danger opacity-75" />
            <span className="relative">{unreadCount > 9 ? "9+" : unreadCount}</span>
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-[320px] max-w-[86vw] rounded-xl border border-line bg-surface shadow-[var(--shadow-lift)] modal-panel">
          <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
            <span className="text-[13px] font-semibold">Notificaciones</span>
            {unreadCount > 0 && (
              <button onClick={onMarkAllRead} className="text-[11px] font-semibold text-accent">
                Marcar todas leídas
              </button>
            )}
          </div>
          <div className="max-h-[360px] overflow-y-auto">
            {notifs.length === 0 ? (
              <p className="p-4 text-center text-[12.5px] text-ink-faint">Sin notificaciones.</p>
            ) : (
              notifs.map((n) => (
                <button
                  key={n.id}
                  onClick={() => onMarkRead(n.id)}
                  className={`block w-full border-b border-line px-3.5 py-2.5 text-left transition-colors last:border-b-0 hover:bg-surface-2 ${
                    n.leido ? "" : "bg-accent-soft/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {!n.leido && <span className="h-1.5 w-1.5 flex-none rounded-full bg-accent" />}
                    <span className="text-[12.5px] font-semibold">{n.titulo}</span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-ink-soft">{n.cuerpo}</div>
                  <div className="mt-1 text-[10.5px] text-ink-faint">
                    {n.tipo === "admin" && n.from_nombre ? `${n.from_nombre} · ` : ""}
                    {fmtDate(n.created_at.slice(0, 10))}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
