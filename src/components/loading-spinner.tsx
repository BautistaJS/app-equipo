export default function LoadingSpinner({ size = 44, label = "Cargando…" }: { size?: number; label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14">
      <div
        className="flex flex-none items-center justify-center overflow-hidden rounded-full bg-white shadow-[var(--shadow)]"
        style={{ width: size + 14, height: size + 14 }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- logo local en /public, girado como spinner, no necesita optimización de next/image */}
        <img
          src="/loading-mark.jpg"
          alt=""
          width={size}
          height={size}
          className="animate-spin"
          style={{ width: size, height: size, animationDuration: "1.3s" }}
        />
      </div>
      {label && <p className="text-[13px] text-ink-faint">{label}</p>}
    </div>
  );
}
