"use client";

import { useEffect, useRef } from "react";

/** Tarjeta que se inclina con el mouse (o con el movimiento del celular) y tiene un
 * brillo que la recorre, como la Apple Card / un pase de Apple Wallet. */
export default function TarjetaInclinable({
  className = "",
  style,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function poner(x: number, y: number) {
    const el = ref.current;
    if (!el) return;
    // x, y en -1..1 respecto del centro
    el.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${((x + 1) * 50).toFixed(1)}%`);
    el.style.setProperty("--gy", `${((y + 1) * 50).toFixed(1)}%`);
    el.style.setProperty("--brillo", "1");
  }

  function soltar() {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("is-activa");
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--brillo", "0");
  }

  function onMove(e: React.PointerEvent) {
    if (e.pointerType === "touch") return;
    const el = ref.current;
    if (!el) return;
    el.classList.add("is-activa");
    const r = el.getBoundingClientRect();
    poner(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  }

  // Celular: giroscopio. En iOS pide permiso, así que ahí queda quieta (sin romper nada).
  useEffect(() => {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return;
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: unknown };
    if (typeof D.requestPermission === "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    function onOrient(e: DeviceOrientationEvent) {
      if (e.gamma == null || e.beta == null) return;
      const x = Math.max(-1, Math.min(1, e.gamma / 30));
      const y = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
      poner(x, y);
    }
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, []);

  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={soltar} className={`tarjeta-inclinable ${className}`} style={style}>
      {children}
      <span className="tarjeta-brillo" aria-hidden="true" />
    </div>
  );
}
