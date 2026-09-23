import { useId } from "react";

/** Reloj de arena: la arena de arriba baja y la de abajo sube según cuánto tiempo pasó (pct 0→1). */
export default function RelojArena({ pct, size = 22 }: { pct: number; size?: number }) {
  const p = Math.max(0, Math.min(1, pct));
  // Cada bulbo es un triángulo de 22 de alto; el nivel de arena sube/baja dentro de esa altura.
  const arribaAlto = 22 * (1 - p);
  const abajoAlto = 22 * p;
  const id = useId().replace(/:/g, "");
  const arribaId = `reloj-arriba-${id}`;
  const abajoId = `reloj-abajo-${id}`;

  return (
    <svg viewBox="0 0 20 44" width={size} height={size * 2.2} aria-hidden="true">
      <defs>
        <clipPath id={arribaId}>
          <polygon points="2,2 18,2 10,20" />
        </clipPath>
        <clipPath id={abajoId}>
          <polygon points="10,24 18,42 2,42" />
        </clipPath>
      </defs>
      {/* vidrio */}
      <path
        d="M2 2 H18 L10 21 L18 42 H2 L10 21 Z"
        fill="none"
        stroke="var(--warn)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <rect x="0" y="0" width="20" height="3" rx="1.5" fill="var(--warn)" />
      <rect x="0" y="41" width="20" height="3" rx="1.5" fill="var(--warn)" />
      {/* arena de arriba: se achica desde abajo del triángulo hacia la punta */}
      <g clipPath={`url(#${arribaId})`}>
        <rect x="0" y={2 + (22 - arribaAlto)} width="20" height={arribaAlto} fill="var(--warn)" opacity="0.85" />
      </g>
      {/* arena de abajo: se acumula desde la base hacia arriba */}
      <g clipPath={`url(#${abajoId})`}>
        <rect x="0" y={42 - abajoAlto} width="20" height={abajoAlto} fill="var(--warn)" opacity="0.85" />
      </g>
      {/* hilito cayendo, mientras quede tiempo */}
      {p < 0.98 && <rect x="9.3" y="19" width="1.4" height="4" fill="var(--warn)" opacity="0.7" />}
    </svg>
  );
}
