export default function LoadingSpinner({ size = 34, label = "Cargando…" }: { size?: number; label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8">
      {/* eslint-disable-next-line @next/next/no-img-element -- logo local en /public, girado como spinner, no necesita optimización de next/image */}
      <img
        src="/loading-mark.png"
        alt=""
        width={size}
        height={size}
        className="animate-spin"
        style={{ width: size, height: size, animationDuration: "0.9s" }}
      />
      {label && <p className="text-[12.5px] text-ink-faint">{label}</p>}
    </div>
  );
}
