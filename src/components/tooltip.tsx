/** Tooltip propio (CSS puro, sin JS de posicionamiento) — reemplaza title="" nativo para íconos/acciones ambiguas. */
export default function Tooltip({
  label,
  side = "top",
  children,
}: {
  label: string;
  side?: "top" | "bottom";
  children: React.ReactNode;
}) {
  return (
    <span className="tooltip-host">
      {children}
      <span className={`tooltip-bubble ${side === "bottom" ? "tooltip-bubble-bottom" : ""}`} role="tooltip">
        {label}
      </span>
    </span>
  );
}
