"use client";

import { useEffect, useState, type RefObject } from "react";

/** Blur progresivo en el borde superior de una lista con scroll (estilo iOS/Linear):
 * aparece solo cuando hay contenido tapado arriba del todo, en vez de un fade fijo
 * que se ve igual esté o no haya más para scrollear. Montar como primer hijo del
 * contenedor con overflow-y-auto, pasándole un ref a ESE mismo contenedor. */
export default function ScrollEdgeBlur({ targetRef }: { targetRef: RefObject<HTMLElement | null> }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;
    function onScroll() {
      setVisible((el as HTMLElement).scrollTop > 4);
    }
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [targetRef]);

  return <div className={`scroll-edge-blur ${visible ? "is-visible" : ""}`} aria-hidden="true" />;
}
