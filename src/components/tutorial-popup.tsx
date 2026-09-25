"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Play } from "lucide-react";

const TOUR_KEY = "tutorial_video";
const VIDEO_ID = "MNDmo1r7WRw";

/** Popup de bienvenida con el video tutorial. Se muestra hasta que la persona toca
 * "YA LO VI" — eso queda guardado en su perfil (tours_seen), así que no vuelve a
 * aparecer en ningún dispositivo. "Ver después" lo cierra sin marcarlo. */
export default function TutorialPopup({ userId }: { userId: string }) {
  const supabase = createClient();
  const [abierto, setAbierto] = useState(false);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    (async () => {
      const { data } = await supabase.from("profiles").select("tours_seen").eq("id", userId).maybeSingle();
      if ((data?.tours_seen ?? []).includes(TOUR_KEY)) return;
      // Después del splash de marca, para no pisarlo.
      timer = setTimeout(() => setAbierto(true), 1800);
    })();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function yaLoVi() {
    setGuardando(true);
    const { data } = await supabase.from("profiles").select("tours_seen").eq("id", userId).maybeSingle();
    const vistos = data?.tours_seen ?? [];
    await supabase
      .from("profiles")
      .update({ tours_seen: vistos.includes(TOUR_KEY) ? vistos : [...vistos, TOUR_KEY] })
      .eq("id", userId);
    setGuardando(false);
    setAbierto(false);
  }

  if (!abierto) return null;

  return (
    <div className="modal-backdrop fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm">
      <div className="modal-panel w-full max-w-[640px] rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-lift)] sm:p-5">
        <h3 className="mb-3 text-center font-display text-[20px] font-semibold">Cómo usar nuestra app</h3>
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
          {reproduciendo ? (
            <iframe
              className="absolute inset-0 h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0`}
              title="Cómo usar nuestra app"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => setReproduciendo(true)}
              aria-label="Reproducir el video"
              className="group absolute inset-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- miniatura local en /public */}
              <img src="/tutorial-miniatura.webp" alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/15 transition group-hover:bg-black/25">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg">
                  <Play size={28} strokeWidth={2.5} fill="currentColor" />
                </span>
              </span>
            </button>
          )}
        </div>
        <p className="mt-3 text-center text-[13px] text-ink-soft">
          Mirá este video para sacarle el máximo provecho a la app.
        </p>
        <button type="button" onClick={yaLoVi} disabled={guardando} className="btn-primary mt-3 w-full">
          {guardando ? "Guardando…" : "YA LO VI"}
        </button>
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="mt-2 w-full rounded-lg py-2 text-center text-[13px] font-semibold text-ink-faint hover:bg-surface-2"
        >
          Ver después
        </button>
      </div>
    </div>
  );
}
