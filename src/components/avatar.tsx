"use client";

import { ViewTransition, useContext, useState } from "react";
import { initials } from "@/lib/utils";
import { nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import { NivelIdCtx, useNivelDe, usePuntosDe } from "@/components/niveles-context";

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
  progreso = false,
  blurUp = false,
}: {
  nombre: string;
  url?: string | null;
  size?: number;
  /** "streak" (racha activa, 3+ días) o "leader" (líder del ranking del mes). */
  frame?: AvatarFrame;
  /** Si no se pasa, se toma del ProfileLink que lo envuelve (si hay). */
  userId?: string;
  /** Suma un anillo parcial alrededor mostrando el avance hacia el próximo nivel. */
  progreso?: boolean;
  /** Arranca desenfocada y se aclara al terminar de cargar — solo para el avatar grande de Perfil. */
  blurUp?: boolean;
}) {
  const [cargada, setCargada] = useState(false);
  const nivel = useNivelDe(userId);
  const estilo = nivelEstilo(nivel);
  const puntos = usePuntosDe(userId);
  const { siguiente } = nivelForPuntos(puntos ?? 0);
  const ctxId = useContext(NivelIdCtx);
  const idTransicion = userId ?? ctxId;

  let boxShadow: string | undefined;
  if (frame === "leader") {
    boxShadow = "0 0 0 2.5px var(--surface), 0 0 0 4.5px #f5a524";
  } else if (estilo) {
    boxShadow = `0 0 0 2px var(--surface), 0 0 0 4px ${estilo.color}${estilo.brillo ? `, 0 0 ${Math.max(8, size * 0.35)}px ${estilo.color}99` : ""}`;
  } else if (frame === "streak") {
    boxShadow = "0 0 0 2.5px var(--surface), 0 0 0 4px var(--accent)";
  }

  const contenidoAvatar = url ? (
    // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are user-uploaded Supabase Storage links, not local assets
    <img
      src={url}
      alt={nombre}
      width={size}
      height={size}
      className="flex-none rounded-full object-cover"
      style={{
        width: size,
        height: size,
        boxShadow,
        filter: blurUp && !cargada ? "blur(10px)" : "none",
        transition: blurUp ? "filter 0.4s ease" : undefined,
      }}
      onLoad={() => blurUp && setCargada(true)}
    />
  ) : (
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

  // El avatar "viaja" de la lista a la página de perfil (mismo id = misma identidad
  // visual para el navegador) en vez de cortar seco de una pantalla a otra.
  const avatarEl = idTransicion ? (
    <ViewTransition name={`avatar-${idTransicion}`} share="morph" default="none">
      {contenidoAvatar}
    </ViewTransition>
  ) : (
    contenidoAvatar
  );

  if (!progreso || !siguiente || puntos == null) return avatarEl;

  const actual = nivelForPuntos(puntos).actual;
  const pct = Math.max(0, Math.min(100, Math.round(((puntos - actual.min) / (siguiente.min - actual.min)) * 100)));
  const colorAnillo = estilo?.color ?? "var(--accent)";

  return (
    <span
      className="avatar-progreso"
      title={`${puntos - actual.min}/${siguiente.min - actual.min} puntos para ${siguiente.nombre}`}
      style={{
        width: size + 8,
        height: size + 8,
        ["--anillo" as string]: `conic-gradient(${colorAnillo} ${pct}%, color-mix(in srgb, ${colorAnillo} 20%, transparent) ${pct}% 100%)`,
      }}
    >
      <span className="avatar-progreso-anillo" style={{ background: "var(--anillo)" }} />
      {avatarEl}
    </span>
  );
}
