"use client";

import { useEffect, useState } from "react";
import { onCelebration } from "@/lib/celebrations";
import { playNotifSound } from "@/lib/sound";

type Item = { id: number; clienteNombre: string; ownerNombre: string };

let nextId = 1;

/** Cartel de felicitaciones para todo el equipo cuando alguien suma un cliente nuevo hoy. */
export default function CelebrationToast() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    return onCelebration(({ clienteNombre, ownerNombre }) => {
      const id = nextId++;
      setItems((prev) => [...prev, { id, clienteNombre, ownerNombre }]);
      playNotifSound();
      setTimeout(() => {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }, 6000);
    });
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[68] flex flex-col items-center gap-2 px-4">
      {items.map((it) => (
        <div
          key={it.id}
          className="animate-slide-in-right pointer-events-auto flex items-center gap-2 rounded-full border-2 border-accent bg-accent-soft px-5 py-2.5 text-[13px] font-semibold text-accent shadow-[var(--shadow-lift)]"
        >
          <span className="text-[16px]">🎉</span>
          <span>
            {it.ownerNombre} sumó un cliente nuevo: <span className="font-bold">{it.clienteNombre}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
