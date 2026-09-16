"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SectionIntro({ id, title, tips }: { id: string; title: string; tips: string[] }) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      const { data } = await supabase.from("profiles").select("tours_seen").eq("id", user.id).maybeSingle();
      const seen = data?.tours_seen ?? [];
      if (!seen.includes(id)) setOpen(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function dismiss() {
    setOpen(false);
    if (!userId) return;
    const { data } = await supabase.from("profiles").select("tours_seen").eq("id", userId).maybeSingle();
    const seen = data?.tours_seen ?? [];
    if (seen.includes(id)) return;
    await supabase
      .from("profiles")
      .update({ tours_seen: [...seen, id] })
      .eq("id", userId);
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
