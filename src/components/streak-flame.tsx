function tier(streak: number) {
  if (streak >= 30) return { color: "#f5a524", glow: "#f5a52466", scale: 1.25 };
  if (streak >= 14) return { color: "#f2751a", glow: "#f2751a4d", scale: 1.12 };
  if (streak >= 7) return { color: "#e2622a", glow: "#e2622a40", scale: 1.05 };
  if (streak >= 1) return { color: "#c97a3d", glow: "transparent", scale: 1 };
  return { color: "var(--ink-faint)", glow: "transparent", scale: 0.9 };
}

/** Ícono de fuego estilo Duolingo — crece y se pone más intenso con la racha. */
export default function StreakFlame({ streak, size = 40 }: { streak: number; size?: number }) {
  const t = tier(streak);
  return (
    <div className="flex flex-col items-center gap-0.5" title={`${streak} día${streak === 1 ? "" : "s"} de racha`}>
      <div
        className={`flex items-center justify-center rounded-full ${t.glow !== "transparent" ? "flame-pulse" : ""}`}
        style={
          {
            width: size,
            height: size,
            "--flame-glow-size": `${size * 0.5}px`,
            "--flame-glow-color": t.glow,
          } as React.CSSProperties
        }
      >
        <svg
          viewBox="0 0 24 24"
          width={size * t.scale}
          height={size * t.scale}
          fill={t.color}
          style={{ transition: "fill 0.4s ease, width 0.3s ease, height 0.3s ease" }}
        >
          <path d="M12 2c1 3-2 4.5-2 7.2a2 2 0 004 0c0-1 .5-1.5.5-1.5 1.5 1.8 2.5 3.7 2.5 5.8a5 5 0 01-10 0c0-4 3-5.5 3-8.5 0-1.2.7-2.3 2-3z" />
        </svg>
      </div>
      <span className="num text-[11px] font-bold" style={{ color: t.color }}>
        {streak}
      </span>
    </div>
  );
}
