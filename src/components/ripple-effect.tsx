"use client";

import { useEffect } from "react";

/**
 * Ripple estilo Material al tocar botones (y cualquier futura tarjeta con
 * la clase .rippleable) — un solo listener delegado, no hay que tocar cada
 * botón existente. Opt-out con .no-ripple (ej. la campanita, que tiene un
 * badge que se saldría del recorte que necesita el ripple).
 */
export default function RippleEffect() {
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (e.button !== 0) return;
      const target = (e.target as HTMLElement)?.closest<HTMLElement>(
        ".btn-primary, .btn-ghost, .icon-btn, .rippleable",
      );
      if (!target || target.closest(".no-ripple")) return;
      if (target instanceof HTMLButtonElement && target.disabled) return;

      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.6;
      const span = document.createElement("span");
      span.className = "ripple-dot";
      span.style.width = `${size}px`;
      span.style.height = `${size}px`;
      span.style.left = `${e.clientX - rect.left - size / 2}px`;
      span.style.top = `${e.clientY - rect.top - size / 2}px`;

      const computed = getComputedStyle(target);
      if (computed.position === "static") target.classList.add("ripple-host");
      target.classList.add("ripple-clip");
      target.appendChild(span);
      span.addEventListener("animationend", () => span.remove(), { once: true });
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return null;
}
