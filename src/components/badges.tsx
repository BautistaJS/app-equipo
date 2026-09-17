export type BadgeDef = { id: string; icon: string; label: string; unlocked: boolean };

export function buildBadges(opts: {
  totalClientes: number;
  calificados: number;
  bestStreak: number;
  metaCumplida: boolean;
}): BadgeDef[] {
  return [
    { id: "primer_cliente", icon: "🌱", label: "Primer cliente", unlocked: opts.totalClientes >= 1 },
    { id: "diez_clientes", icon: "💼", label: "10 clientes calificados", unlocked: opts.calificados >= 10 },
    { id: "racha_7", icon: "🔥", label: "Racha de 7 días", unlocked: opts.bestStreak >= 7 },
    { id: "racha_30", icon: "🏆", label: "Racha de 30 días", unlocked: opts.bestStreak >= 30 },
    { id: "meta_cumplida", icon: "🎯", label: "Meta cumplida", unlocked: opts.metaCumplida },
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
