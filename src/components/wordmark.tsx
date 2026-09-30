"use client";

import { useEffect, useState } from "react";

/** Lockup de marca: ícono + "NEXT LEVEL" con el mismo tamaño/trazo/tracking en
 * todos los lugares donde aparece (antes cada pantalla tenía su propia mezcla
 * suelta de ícono + <h1> con tipografía distinta). */

const TEXT_SIZES = {
  sm: { fontSize: 16, tracking: "0.05em" },
  md: { fontSize: 18, tracking: "0.055em" },
  lg: { fontSize: 26, tracking: "0.08em" },
} as const;

type WordmarkSize = keyof typeof TEXT_SIZES;

export function WordmarkText({ size = "md", className = "" }: { size?: WordmarkSize; className?: string }) {
  const cfg = TEXT_SIZES[size];
  return (
    <span
      className={`font-display font-semibold leading-none text-ink whitespace-nowrap ${className}`}
      style={{ fontSize: cfg.fontSize, letterSpacing: cfg.tracking }}
    >
      NEXT LEVEL
    </span>
  );
}

const MARK_BOX: Record<WordmarkSize, number> = { sm: 32, md: 34, lg: 56 };
const MARK_RADIUS: Record<WordmarkSize, number> = { sm: 8, md: 9, lg: 16 };
const MARK_PAD: Record<WordmarkSize, number> = { sm: 6, md: 6, lg: 10 };

export function WordmarkIcon({ size = "md", className = "" }: { size?: WordmarkSize; className?: string }) {
  const box = MARK_BOX[size];
  // Saludo chiquito: si el splash completo ya se vio esta sesión (no va a volver a
  // aparecer), el ícono del sidebar/topbar tiene un pulso de glow único al montar —
  // en la primerísima carga (splash a punto de mostrarse) todavía no está marcado,
  // así que ahí no pulsa y no compite con el splash grande.
  const [saludo, setSaludo] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("splash_seen")) setSaludo(true);
    } catch {}
  }, []);
  return (
    <div
      className={`flex flex-none items-center justify-center bg-accent ${saludo ? "wordmark-icon-saludo" : ""} ${className}`}
      style={{ width: box, height: box, borderRadius: MARK_RADIUS[size], padding: MARK_PAD[size] }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- logo local en /public, muchos tamaños fijos */}
      <img src="/loading-mark.png" alt="" className="h-full w-full object-contain" />
    </div>
  );
}

export default function Wordmark({
  size = "md",
  orientation = "horizontal",
  gap = "gap-2.5",
  className = "",
  iconClassName = "",
}: {
  size?: WordmarkSize;
  orientation?: "horizontal" | "stacked";
  gap?: string;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <div className={`flex items-center ${orientation === "stacked" ? "flex-col" : "flex-row"} ${gap} ${className}`}>
      <WordmarkIcon size={size} className={iconClassName} />
      <WordmarkText size={size} />
    </div>
  );
}
