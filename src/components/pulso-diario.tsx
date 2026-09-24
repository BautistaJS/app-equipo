"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PulsoDiario as PulsoRow, Profile } from "@/lib/database.types";
import { todayLocalISO } from "@/lib/utils";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import { useToast } from "@/components/toast-provider";

const OPCIONES = [
  { emoji: "🔥" as const, label: "A full con el negocio" },
  { emoji: "😅" as const, label: "No hice mucho" },
  { emoji: "😴" as const, label: "Descanso" },
];

/**
 * Pulso diario del equipo, al estilo BeReal: un emoji rápido de cómo viene el día, visible
 * para todos. El aviso para responder llega por push (mismo cron matutino de las 9am —
 * el plan de Vercel no permite variar la hora día a día sin más cron jobs).
 */
export default function PulsoDiario({ userId }: { userId: string }) {
  const supabase = createClient();
  const hoy = todayLocalISO();
  const [filas, setFilas] = useState<PulsoRow[]>([]);
  const [perfiles, setPerfiles] = useState<Record<string, Pick<Profile, "nombre" | "avatar_url">>>({});
  const [enviando, setEnviando] = useState(false);
  const [loading, setLoading] = useState(true);
  const notify = useToast();

  async function cargar() {
    const [{ data: pulso }, { data: gente }] = await Promise.all([
      supabase.from("pulso_diario").select("*").eq("fecha", hoy),
      supabase.from("profiles").select("id, nombre, avatar_url"),
    ]);
    setFilas(pulso ?? []);
    setPerfiles(Object.fromEntries((gente ?? []).map((p) => [p.id, { nombre: p.nombre, avatar_url: p.avatar_url }])));
    setLoading(false);
  }

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mia = filas.find((f) => f.owner_id === userId);

  async function responder(emoji: (typeof OPCIONES)[number]["emoji"]) {
    setEnviando(true);
    const { error } = await supabase
      .from("pulso_diario")
      .upsert({ owner_id: userId, fecha: hoy, emoji }, { onConflict: "owner_id,fecha" });
    setEnviando(false);
    if (error) {
      notify("No pudimos guardar tu respuesta. Probá de nuevo.", "error");
      return;
    }
    notify("¡Gracias por contar cómo venís! 🙌");
    cargar();
  }

  const otros = filas.filter((f) => f.owner_id !== userId);

  if (loading) return null;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <h3 className="mb-1 text-[15px] font-semibold">💬 ¿Cómo va tu día?</h3>
      {!mia ? (
        <>
          <p className="mb-3.5 text-[13px] text-ink-soft">Elegí una y ya está — se la compartís al resto del equipo.</p>
          <div className="flex flex-wrap gap-2">
            {OPCIONES.map((o) => (
              <button
                key={o.emoji}
                type="button"
                disabled={enviando}
                onClick={() => responder(o.emoji)}
                className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[13px] font-semibold transition-colors hover:bg-surface-2 disabled:opacity-60"
              >
                <span className="text-[16px]">{o.emoji}</span>
                {o.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="mb-3.5 text-[13px] text-ink-soft">
          Respondiste {mia.emoji} {OPCIONES.find((o) => o.emoji === mia.emoji)?.label} hoy. {otros.length > 0 ? "Así viene el resto:" : "Todavía nadie más respondió."}
        </p>
      )}

      {filas.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          {filas.map((f) => {
            const p = perfiles[f.owner_id];
            if (!p) return null;
            return (
              <ProfileLink key={f.owner_id} id={f.owner_id} className="flex items-center gap-1.5 rounded-full border border-line py-0.5 pl-0.5 pr-2.5">
                <span className="relative flex-none">
                  <Avatar nombre={p.nombre} url={p.avatar_url} size={22} />
                  <span className="absolute -bottom-1 -right-1 text-[12px] leading-none">{f.emoji}</span>
                </span>
                <span className="text-[12px] font-semibold">{p.nombre.split(" ")[0]}</span>
              </ProfileLink>
            );
          })}
        </div>
      )}
    </div>
  );
}
