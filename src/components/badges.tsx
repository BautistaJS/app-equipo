import { Lock } from "lucide-react";

export type BadgeDef = { id: string; icon: string; label: string; unlocked: boolean };

export const BADGE_ICONS: Record<string, string> = {
  primeros_pasos: "🚀",
  primer_cliente: "🌱",
  diez_clientes: "💼",
  racha_7: "🔥",
  racha_30: "🏆",
  meta_cumplida: "🎯",
  veinticinco_clientes: "🎖️",
  primer_millon: "💰",
};

export const BADGE_LABELS: Record<string, string> = {
  primeros_pasos: "Primeros pasos",
  primer_cliente: "Primer cliente",
  diez_clientes: "10 clientes calificados",
  racha_7: "Racha de 7 días",
  racha_30: "Racha de 30 días",
  meta_cumplida: "Meta cumplida",
  veinticinco_clientes: "25 clientes calificados",
  primer_millon: "Tu primer millón facturado",
};

export function buildBadges(opts: {
  totalClientes: number;
  calificados: number;
  bestStreak: number;
  metaCumplida: boolean;
  misionesCumplidas: boolean;
  totalIngresoArs?: number;
}): BadgeDef[] {
  return [
    { id: "primeros_pasos", icon: BADGE_ICONS.primeros_pasos, label: BADGE_LABELS.primeros_pasos, unlocked: opts.misionesCumplidas },
    { id: "primer_cliente", icon: BADGE_ICONS.primer_cliente, label: BADGE_LABELS.primer_cliente, unlocked: opts.totalClientes >= 1 },
    { id: "diez_clientes", icon: BADGE_ICONS.diez_clientes, label: BADGE_LABELS.diez_clientes, unlocked: opts.calificados >= 10 },
    { id: "veinticinco_clientes", icon: BADGE_ICONS.veinticinco_clientes, label: BADGE_LABELS.veinticinco_clientes, unlocked: opts.calificados >= 25 },
    { id: "primer_millon", icon: BADGE_ICONS.primer_millon, label: BADGE_LABELS.primer_millon, unlocked: (opts.totalIngresoArs ?? 0) >= 1_000_000 },
    { id: "racha_7", icon: BADGE_ICONS.racha_7, label: BADGE_LABELS.racha_7, unlocked: opts.bestStreak >= 7 },
    { id: "racha_30", icon: BADGE_ICONS.racha_30, label: BADGE_LABELS.racha_30, unlocked: opts.bestStreak >= 30 },
    { id: "meta_cumplida", icon: BADGE_ICONS.meta_cumplida, label: BADGE_LABELS.meta_cumplida, unlocked: opts.metaCumplida },
  ];
}

export default function Badges({ badges, size = "sm" }: { badges: BadgeDef[]; size?: "sm" | "lg" }) {
  const w = size === "lg" ? 92 : 76;
  const iconSize = size === "lg" ? "text-[32px]" : "text-[22px]";
  const pad = size === "lg" ? "p-3.5" : "p-2.5";
  return (
    <div className="flex flex-wrap gap-2.5">
      {badges.map((b) => (
        <div
          key={b.id}
          title={b.unlocked ? b.label : `${b.label} — todavía no`}
          className={`relative flex flex-col items-center gap-1 overflow-hidden rounded-lg border ${pad} ${
            b.unlocked ? "badge-brillo card-hover border-line bg-surface" : "border-line/50 bg-surface-2 opacity-55 grayscale"
          }`}
          style={{ width: w }}
        >
          {!b.unlocked && (
            <span className="badge-lock" aria-hidden="true">
              <Lock size={10} strokeWidth={2.5} />
            </span>
          )}
          <span className={iconSize}>{b.icon}</span>
          <span className="text-center text-[11px] font-semibold leading-tight text-ink-soft">{b.label}</span>
        </div>
      ))}
    </div>
  );
}
