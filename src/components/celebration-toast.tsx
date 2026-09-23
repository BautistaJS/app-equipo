"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  aplaudirA,
  onCalificadoCelebration,
  onCelebration,
  onNivelCelebration,
  onRecordCelebration,
} from "@/lib/celebrations";
import { playCalificado, playNivel, playNotifSound } from "@/lib/sound";
import { fireConfetti } from "@/lib/confetti";

type Item = {
  id: number;
  emoji: string;
  ownerId: string | null;
  contexto: string;
  dorado: boolean;
  aplaudido: boolean;
  contenido: React.ReactNode;
  closing?: boolean;
};

let nextId = 1;
const DURACION = 9000;
const SALIDA_MS = 180;

function cerrar(setItems: React.Dispatch<React.SetStateAction<Item[]>>, id: number) {
  setItems((prev) => prev.map((x) => (x.id === id ? { ...x, closing: true } : x)));
  setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), SALIDA_MS);
}

/** Carteles de festejo para todo el equipo (cliente nuevo, calificado, récord de racha, subida de nivel), con botones para aplaudir. */
export default function CelebrationToast() {
  const [items, setItems] = useState<Item[]>([]);
  const [meId, setMeId] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setMeId(data.session?.user.id ?? null));

    function agregar(it: Omit<Item, "id" | "aplaudido">) {
      const id = nextId++;
      setItems((prev) => [...prev, { ...it, id, aplaudido: false }]);
      setTimeout(() => cerrar(setItems, id), DURACION);
    }

    const offs = [
      onCelebration(({ clienteNombre, ownerNombre, ownerId }) => {
        agregar({
          emoji: "🎉",
          ownerId,
          contexto: `Sumaste a ${clienteNombre} al equipo`,
          dorado: false,
          contenido: (
            <>
              {ownerNombre} sumó un cliente nuevo: <span className="font-bold">{clienteNombre}</span>
            </>
          ),
        });
        playNotifSound();
      }),
      onCalificadoCelebration(({ clienteNombre, ownerNombre, ownerId }) => {
        agregar({
          emoji: "🏅",
          ownerId,
          contexto: `Calificaste a ${clienteNombre}`,
          dorado: true,
          contenido: (
            <>
              ¡NUEVO CALIFICADO! {ownerNombre} calificó a <span className="font-bold">{clienteNombre}</span>
            </>
          ),
        });
        playCalificado();
        fireConfetti(2200);
      }),
      onRecordCelebration(({ ownerNombre, dias, ownerId }) => {
        agregar({
          emoji: "🏆",
          ownerId,
          contexto: `Superaste tu racha más larga: ${dias} días`,
          dorado: true,
          contenido: (
            <>
              {ownerNombre} superó su propia racha más larga: <span className="font-bold">{dias} días</span> seguidos
            </>
          ),
        });
        playNotifSound();
        fireConfetti();
      }),
      onNivelCelebration(({ ownerNombre, nivelNombre, nivelIcon, ownerId }) => {
        agregar({
          emoji: nivelIcon,
          ownerId,
          contexto: `Llegaste a ${nivelNombre}`,
          dorado: true,
          contenido: (
            <>
              {ownerNombre} subió de nivel: <span className="font-bold">{nivelNombre}</span>
            </>
          ),
        });
        playNivel();
        fireConfetti(2200);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  function aplaudir(it: Item, emoji: "👏" | "🔥") {
    if (!it.ownerId) return;
    aplaudirA(it.ownerId, emoji, it.contexto);
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, aplaudido: true } : x)));
    setTimeout(() => cerrar(setItems, it.id), 1600);
  }

  async function compartir(it: Item) {
    const url = `/api/og/logro?emoji=${encodeURIComponent(it.emoji)}&titulo=${encodeURIComponent(it.contexto)}&dorado=${it.dorado ? "1" : "0"}`;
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
      // si falla, el logro ya quedó registrado igual — no hay nada más que hacer
    }
  }

  if (items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[68] flex flex-col items-center gap-2 px-4">
      {items.map((it) => {
        const puedeAplaudir = !!it.ownerId && it.ownerId !== meId;
        return (
          <div
            key={it.id}
            className={`pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl border-2 px-4 py-2.5 text-[13px] font-semibold shadow-[var(--shadow-lift)] ${
              it.closing ? "toast-exit" : "animate-slide-in-right"
            }`}
            style={
              it.dorado
                ? { borderColor: "var(--gold)", background: "var(--gold-soft)", color: "var(--gold)" }
                : { borderColor: "var(--accent)", background: "var(--accent-soft)", color: "var(--accent)" }
            }
          >
            <span className="flex items-center gap-2">
              <span className="text-[16px]">{it.emoji}</span>
              <span>{it.contenido}</span>
            </span>
            {puedeAplaudir &&
              (it.aplaudido ? (
                <span className="text-[12px]">¡Aplauso enviado!</span>
              ) : (
                <span className="flex gap-1">
                  {(["👏", "🔥"] as const).map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => aplaudir(it, e)}
                      aria-label={e === "👏" ? "Aplaudir" : "Mandar fuego"}
                      className="rounded-full border border-current bg-surface px-2.5 py-0.5 text-[14px] leading-none transition-transform hover:scale-110"
                    >
                      {e}
                    </button>
                  ))}
                </span>
              ))}
            {it.ownerId === meId && (
              <button
                type="button"
                onClick={() => compartir(it)}
                className="flex-none rounded-full border border-current bg-surface px-2.5 py-1 text-[11px] font-semibold"
              >
                Compartir
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
