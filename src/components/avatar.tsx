"use client";

import { initials } from "@/lib/utils";
import { nivelEstilo } from "@/lib/niveles";
import { useNivelDe } from "@/components/niveles-context";

const PARES: [string, string][] = [
  ["#1fae7e", "#0f8aa5"],
  ["#3b6fc4", "#7c5cc4"],
  ["#b6812e", "#8a5a12"],
  ["#c14f74", "#7c5cc4"],
  ["#c2703a", "#c14f74"],
  ["#0c8558", "#3b6fc4"],
  ["#7c5cc4", "#0f8aa5"],
  ["#0f8aa5", "#1fae7e"],
];

/** Degradé estable por persona: el mismo nombre siempre da los mismos colores. */
function degradeDe(nombre: string) {
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = PARES[h % PARES.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export type AvatarFrame = "streak" | "leader" | null;

export default function Avatar({
  nombre,
  url,
  size = 30,
  frame = null,
  userId,
}: {
  nombre: string;
  url?: string | null;
  size?: number;
  /** "streak" (racha activa, 3+ días) o "leader" (líder del ranking del mes). */
  frame?: AvatarFrame;
  /** Si no se pasa, se toma del ProfileLink que lo envuelve (si hay). */
  userId?: string;
}) {
  const estilo = nivelEstilo(useNivelDe(userId));

  let boxShadow: string | undefined;
  if (frame === "leader") {
    boxShadow = "0 0 0 2.5px var(--surface), 0 0 0 4.5px #f5a524";
  } else if (estilo) {
    boxShadow = `0 0 0 2px var(--surface), 0 0 0 4px ${estilo.color}${estilo.brillo ? `, 0 0 ${Math.max(8, size * 0.35)}px ${estilo.color}99` : ""}`;
  } else if (frame === "streak") {
    boxShadow = "0 0 0 2.5px var(--surface), 0 0 0 4px var(--accent)";
  }

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are user-uploaded Supabase Storage links, not local assets
      <img
        src={url}
        alt={nombre}
        width={size}
        height={size}
        className="flex-none rounded-full object-cover"
        style={{ width: size, height: size, boxShadow }}
      />
    );
  }
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full font-display font-bold text-white"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.4),
        boxShadow,
        background: degradeDe(nombre),
        textShadow: "0 1px 2px rgba(0,0,0,0.25)",
      }}
    >
      {initials(nombre)}
    </span>
  );
}
