export type BadgeDef = { id: string; icon: string; label: string; unlocked: boolean };

export const BADGE_ICONS: Record<string, string> = {
  primer_cliente: "🌱",
  diez_clientes: "💼",
  racha_7: "🔥",
  racha_30: "🏆",
  meta_cumplida: "🎯",
};

export const BADGE_LABELS: Record<string, string> = {
  primer_cliente: "Primer cliente",
  diez_clientes: "10 clientes calificados",
  racha_7: "Racha de 7 días",
  racha_30: "Racha de 30 días",
  meta_cumplida: "Meta cumplida",
};

export function buildBadges(opts: {
  totalClientes: number;
  calificados: number;
  bestStreak: number;
  metaCumplida: boolean;
}): BadgeDef[] {
  return [
    { id: "primer_cliente", icon: BADGE_ICONS.primer_cliente, label: BADGE_LABELS.primer_cliente, unlocked: opts.totalClientes >= 1 },
    { id: "diez_clientes", icon: BADGE_ICONS.diez_clientes, label: BADGE_LABELS.diez_clientes, unlocked: opts.calificados >= 10 },
    { id: "racha_7", icon: BADGE_ICONS.racha_7, label: BADGE_LABELS.racha_7, unlocked: opts.bestStreak >= 7 },
    { id: "racha_30", icon: BADGE_ICONS.racha_30, label: BADGE_LABELS.racha_30, unlocked: opts.bestStreak >= 30 },
    { id: "meta_cumplida", icon: BADGE_ICONS.meta_cumplida, label: BADGE_LABELS.meta_cumplida, unlocked: opts.metaCumplida },
  ];
}

export default function Badges({ badges }: { badges: BadgeDef[] }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {badges.map((b) => (
        <div
          key={b.id}
          title={b.unlocked ? b.label : `${b.label} — todavía no`}
          className={`flex flex-col items-center gap-1 rounded-lg border p-2.5 ${
            b.unlocked ? "border-line bg-surface" : "border-line/50 bg-surface-2 opacity-40 grayscale"
          }`}
          style={{ width: 76 }}
        >
          <span className="text-[22px]">{b.icon}</span>
          <span className="text-center text-[10px] font-semibold leading-tight text-ink-soft">{b.label}</span>
        </div>
      ))}
    </div>
  );
}
