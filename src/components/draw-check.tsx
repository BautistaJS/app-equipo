"use client";

/** Tilde que se "dibuja" (stroke-dasharray) en vez de aparecer de golpe — para
 * marcar el instante en que algo pasa a confirmado/calificado. */
export default function DrawCheck({ size = 15 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="var(--success)" strokeWidth="2" opacity="0.25" />
      <path
        d="M7 12.5l3 3 7-7.5"
        stroke="var(--success)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset="1"
        style={{ animation: "draw-check 0.45s 0.05s ease-out forwards" }}
      />
    </svg>
  );
}
