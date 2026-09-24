"use client";

import { useEffect, useState } from "react";
import { playSplash } from "@/lib/sound";

/** Pantalla de marca breve al abrir la app (una vez por sesión, respeta reducir movimiento). */
export default function BrandSplash() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("splash_seen")) return;
      sessionStorage.setItem("splash_seen", "1");
    } catch {
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    setVisible(true);
    playSplash();
    const t1 = setTimeout(() => setLeaving(true), 950);
    const t2 = setTimeout(() => setVisible(false), 1320);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className={`brand-splash ${leaving ? "brand-splash-out" : ""}`} aria-hidden>
      <div className="brand-splash-mark">
        {/* eslint-disable-next-line @next/next/no-img-element -- ícono local en /public, animación de marca */}
        <img src="/icon.png" alt="" />
      </div>
      <div className="brand-splash-word">NEXT LEVEL</div>
    </div>
  );
}
