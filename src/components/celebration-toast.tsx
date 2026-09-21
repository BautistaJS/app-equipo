"use client";

import { useEffect, useState } from "react";
import { onCalificadoCelebration, onCelebration, onRecordCelebration } from "@/lib/celebrations";
import { playCalificado, playNotifSound } from "@/lib/sound";
import { fireConfetti } from "@/lib/confetti";

type Item =
  | { id: number; kind: "cliente"; clienteNombre: string; ownerNombre: string }
  | { id: number; kind: "calificado"; clienteNombre: string; ownerNombre: string }
  | { id: number; kind: "record"; ownerNombre: string; dias: number };

let nextId = 1;

/** Carteles de felicitaciones para todo el equipo: cliente nuevo hoy, o récord personal de racha. */
export default function CelebrationToast() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    const offCliente = onCelebration(({ clienteNombre, ownerNombre }) => {
      const id = nextId++;
      setItems((prev) => [...prev, { id, kind: "cliente", clienteNombre, ownerNombre }]);
      playNotifSound();
      setTimeout(() => {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }, 6000);
    });
    const offCalificado = onCalificadoCelebration(({ clienteNombre, ownerNombre }) => {
      const id = nextId++;
      setItems((prev) => [...prev, { id, kind: "calificado", clienteNombre, ownerNombre }]);
      playCalificado();
      fireConfetti(2200);
      setTimeout(() => {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }, 8000);
    });
    const offRecord = onRecordCelebration(({ ownerNombre, dias }) => {
      const id = nextId++;
      setItems((prev) => [...prev, { id, kind: "record", ownerNombre, dias }]);
      playNotifSound();
      fireConfetti();
      setTimeout(() => {
        setItems((prev) => prev.filter((it) => it.id !== id));
      }, 7000);
    });
    return () => {
      offCliente();
      offCalificado();
      offRecord();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[68] flex flex-col items-center gap-2 px-4">
      {items.map((it) =>
        it.kind === "calificado" ? (
          <div
            key={it.id}
            className="animate-slide-in-right pointer-events-auto flex items-center gap-2 rounded-full border-2 px-5 py-2.5 text-[13px] font-semibold shadow-[var(--shadow-lift)]"
            style={{ borderColor: "var(--gold)", background: "var(--gold-soft)", color: "var(--gold)" }}
          >
            <span className="text-[16px]">🏅</span>
            <span>
              ¡NUEVO CALIFICADO! {it.ownerNombre} calificó a <span className="font-bold">{it.clienteNombre}</span>
            </span>
          </div>
        ) : it.kind === "record" ? (
          <div
            key={it.id}
            className="animate-slide-in-right pointer-events-auto flex items-center gap-2 rounded-full border-2 px-5 py-2.5 text-[13px] font-semibold shadow-[var(--shadow-lift)]"
            style={{ borderColor: "var(--gold)", background: "var(--gold-soft)", color: "var(--gold)" }}
          >
            <span className="text-[16px]">🏆</span>
            <span>
              {it.ownerNombre} superó su propia racha más larga: <span className="font-bold">{it.dias} días</span>{" "}
              seguidos
            </span>
          </div>
        ) : (
          <div
            key={it.id}
            className="animate-slide-in-right pointer-events-auto flex items-center gap-2 rounded-full border-2 border-accent bg-accent-soft px-5 py-2.5 text-[13px] font-semibold text-accent shadow-[var(--shadow-lift)]"
          >
            <span className="text-[16px]">🎉</span>
            <span>
              {it.ownerNombre} sumó un cliente nuevo: <span className="font-bold">{it.clienteNombre}</span>
            </span>
          </div>
        ),
      )}
    </div>
  );
}
