import Link from "next/link";

export default function NotFound() {
  return (
    <main className="firma relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-bg px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--brand-gradient)" }}
      />
      <div className="relative flex w-full max-w-sm flex-col items-center gap-3 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent p-2.5 shadow-[var(--shadow-lift)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo local en /public */}
          <img src="/loading-mark.png" alt="" className="h-full w-full object-contain" />
        </div>
        <div className="font-display text-[56px] font-bold leading-none text-accent">404</div>
        <h1 className="font-display text-[22px] font-semibold">Esta página no existe</h1>
        <p className="text-[13px] text-ink-soft">
          El link está roto o la pantalla se movió. Volvé al Resumen y seguí desde ahí.
        </p>
        <Link href="/dashboard" className="btn-primary mt-2">
          Ir al Resumen
        </Link>
      </div>
    </main>
  );
}
