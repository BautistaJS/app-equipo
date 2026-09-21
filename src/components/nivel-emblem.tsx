import { useId } from "react";

const PALETA: Record<string, [string, string, string]> = {
  Bronce: ["#e8b07a", "#c07a3e", "#8a5227"],
  Plata: ["#eef1f5", "#aeb7c2", "#7d8896"],
  Oro: ["#ffe58f", "#e3a71b", "#b97a0a"],
  Diamante: ["#a8f0ff", "#5aa9ff", "#b48cff"],
};

const ESCUDO = "M24 3 L42 9 V23 C42 34 34 42 24 46 C14 42 6 34 6 23 V9 Z";

function estrella(cx: number, cy: number, R: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? R : r;
    return `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
  }).join(" ");
}

/** Emblema de cada nivel: Bronce (escudo, 1 galón), Plata (escudo, 2 galones), Oro (escudo con estrella), Diamante (gema). */
export default function NivelEmblem({ nombre, size = 20 }: { nombre: string; size?: number }) {
  const id = useId().replace(/:/g, "");
  const paleta = PALETA[nombre];
  if (!paleta) {
    return (
      <span style={{ fontSize: size * 0.9, lineHeight: 1 }} aria-label={nombre} role="img">
        🌱
      </span>
    );
  }
  const [claro, medio, oscuro] = paleta;
  const grad = `g${id}`;

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={`Nivel ${nombre}`} className="flex-none">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={claro} />
          <stop offset="0.5" stopColor={medio} />
          <stop offset="1" stopColor={oscuro} />
        </linearGradient>
      </defs>
      {nombre === "Diamante" ? (
        <>
          <path d="M14 8 H34 L44 19 L24 43 L4 19 Z" fill={`url(#${grad})`} stroke={oscuro} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M14 8 L19 19 H4 Z M34 8 L29 19 H44 Z" fill="#fff" opacity="0.28" />
          <path d="M19 19 L24 8 L29 19 Z" fill="#fff" opacity="0.5" />
          <path d="M19 19 L24 43 L29 19 Z" fill="#000" opacity="0.1" />
          <path d="M4 19 H44 M14 8 L19 19 L24 43 M34 8 L29 19 L24 43 M19 19 L24 8 L29 19" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" strokeLinejoin="round" />
          <path d="M40 3 L41.6 7 L45.5 8.5 L41.6 10 L40 14 L38.4 10 L34.5 8.5 L38.4 7 Z" fill="#fff" />
        </>
      ) : (
        <>
          <path d={ESCUDO} fill={`url(#${grad})`} stroke={oscuro} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M24 7 L38.5 11.8 V23 C38.5 31.5 32.5 38 24 41.6 C15.5 38 9.5 31.5 9.5 23 V11.8 Z" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.2" />
          {nombre === "Bronce" && (
            <path d="M16 29 L24 21 L32 29" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          )}
          {nombre === "Plata" && (
            <>
              <path d="M16 23.5 L24 15.5 L32 23.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M16 33 L24 25 L32 33" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
          {nombre === "Oro" && (
            <>
              <polygon points={estrella(24, 25, 12.5, 5.4)} fill="#fff" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
              <circle cx="24" cy="25" r="2.2" fill={medio} />
            </>
          )}
        </>
      )}
    </svg>
  );
}
