"use client";

import { useDesgloseDe } from "@/components/niveles-context";
import { nivelForPuntos } from "@/lib/niveles";
import ProgressBar from "@/components/progress-bar";
import NivelEmblem from "@/components/nivel-emblem";
import { BadgeCheck, Flame, Layers, Network, Star, Trophy, Zap, type LucideIcon } from "lucide-react";

/** Tarjeta protagonista: de dónde salen los puntos de nivel de una persona, con
 * barras proporcionales — para que la gamificación no se sienta arbitraria. */
export default function DesgloseNivel({ userId }: { userId: string }) {
  const row = useDesgloseDe(userId);
  if (!row) return null;

  const { actual, siguiente } = nivelForPuntos(row.puntos);
  const pct = siguiente
    ? Math.max(0, Math.min(100, Math.round(((row.puntos - actual.min) / (siguiente.min - actual.min)) * 100)))
    : 100;

  const categorias = [
    { key: "calificados", Icono: BadgeCheck, label: "Clientes calificados", valor: row.calificados * 10 },
    { key: "constancia", Icono: Flame, label: "Constancia", valor: Math.round(row.dias_activos * 2 * row.multiplicador) },
    { key: "actividad", Icono: Layers, label: "Actividad combinada", valor: row.dias_combo * 5 },
    { key: "red", Icono: Network, label: "Red", valor: row.invitados * 3 },
    { key: "logros", Icono: Trophy, label: "Logros", valor: row.insignias * 25 },
    { key: "bonus", Icono: Star, label: "Bonus del equipo", valor: row.bonus ?? 0 },
  ].filter((c) => c.valor > 0) as { key: string; Icono: LucideIcon; label: string; valor: number }[];

  const total = Math.max(1, row.puntos);

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="num flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft"><Zap size={14} strokeWidth={2.2} className="text-accent" /> {row.puntos} XP</div>
      <div className="mt-0.5 flex items-center gap-1.5 font-display text-[22px] font-bold">
        <NivelEmblem nombre={actual.nombre} size={26} /> Nivel {actual.nombre}
      </div>
      <div className="mt-2.5">
        <ProgressBar pct={pct} />
        <div className="mt-1.5 text-[12px] text-ink-soft">
          {siguiente ? (
            <>
              <span className="num font-semibold text-ink">{siguiente.min - row.puntos} XP</span> para subir a{" "}
              {siguiente.nombre}
            </>
          ) : (
            "Nivel máximo alcanzado"
          )}
        </div>
      </div>

      {categorias.length > 0 && (
        <div className="mt-4 flex flex-col gap-2.5 border-t border-line pt-3.5">
          <div className="text-[12px] font-semibold text-ink-soft">¿De dónde vienen tus XP?</div>
          {categorias.map((c) => {
            const p = Math.round((c.valor / total) * 100);
            return (
              <div key={c.key}>
                <div className="mb-1 flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-1.5">
                    <c.Icono size={13} strokeWidth={2} className="text-ink-faint" /> {c.label}
                  </span>
                  <span className="num font-semibold text-ink-soft">
                    +{c.valor} · {p}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-surface-2">
                  <div className="h-1.5 rounded-full bg-accent transition-[width] duration-700 ease-out" style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
