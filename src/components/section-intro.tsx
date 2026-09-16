"use client";

import { useEffect, useState } from "react";

export default function SectionIntro({ id, title, tips }: { id: string; title: string; tips: string[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(`tour-seen-${id}`)) setOpen(true);
    } catch {
      // localStorage puede fallar en navegación privada — sin tour, sin drama.
    }
  }, [id]);

  function dismiss() {
    try {
      localStorage.setItem(`tour-seen-${id}`, "1");
    } catch {
      // idem
    }
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="modal-panel w-full max-w-[420px] rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-lift)]">
        <div className="mb-1 text-[12.5px] font-semibold text-accent">👋 Primera vez acá</div>
        <h3 className="mb-3 font-display text-[17px] font-semibold">{title}</h3>
        <ul className="mb-4 flex flex-col gap-2">
          {tips.map((t, i) => (
            <li key={i} className="flex items-start gap-2 text-[13px] text-ink-soft">
              <span className="mt-0.5 flex-none text-accent">•</span>
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <button onClick={dismiss} className="btn-primary w-full">
          Entendido
        </button>
      </div>
    </div>
  );
}
