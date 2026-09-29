"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ScrollEdgeBlur from "@/components/scroll-edge-blur";

/**
 * Se dibuja en document.body (portal): si una página tiene un ancestro con
 * transform (como la animación de entrada .animate-in), un `fixed` adentro
 * se posiciona respecto de ESE ancestro y el modal aparece a mitad de página.
 */
export default function Modal({
  open,
  title,
  onClose,
  align = "center",
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  align?: "center" | "top";
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(open);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setVisible(true);
      return;
    }
    const t = window.setTimeout(() => setVisible(false), 160);
    return () => window.clearTimeout(t);
  }, [open]);

  if ((!open && !visible) || typeof document === "undefined") return null;
  const closing = !open;
  return createPortal(
    <div
      data-closing={closing || undefined}
      className={`modal-backdrop fixed inset-0 z-[60] flex justify-center overflow-y-auto bg-black/40 p-5 backdrop-blur-sm ${
        align === "top" ? "items-start pt-6 sm:pt-16" : "items-center"
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel flex max-h-[88dvh] w-full max-w-[420px] flex-col rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-lift)]">
        <h3 className="flex-none font-display text-[18px] font-semibold">{title}</h3>
        <div ref={scrollRef} className="mt-4 overflow-y-auto">
          <ScrollEdgeBlur targetRef={scrollRef} />
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
