"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/database.types";
import LoadingSpinner from "@/components/loading-spinner";

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [checking, setChecking] = useState(true);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [nombre, setNombre] = useState("");
  const [referredBy, setReferredBy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

      if (existing) {
        router.replace("/dashboard");
        return;
      }

      const { data: all } = await supabase
        .from("profiles")
        .select("*")
        .order("nombre");

      setProfiles(all ?? []);
      setChecking(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) return;
    if (profiles.length > 0 && !referredBy) {
      setError("Elegí quién te invitó.");
      return;
    }

    setSaving(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/login");
      return;
    }

    const { error } = await supabase.from("profiles").insert({
      id: user.id,
      nombre: nombre.trim(),
      referred_by: profiles.length > 0 ? referredBy : null,
    });

    setSaving(false);

    if (error) {
      setError(error.message);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg">
        <LoadingSpinner />
      </main>
    );
  }

  const hasMembers = profiles.length > 0;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg px-6">
      <svg
        viewBox="0 0 800 400"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[45vh] w-full text-accent opacity-[0.07]"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 320 L100 260 L200 300 L300 180 L400 220 L500 100 L600 160 L700 60 L800 120 L800 400 L0 400 Z"
          fill="currentColor"
        />
      </svg>
      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-accent p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo local en /public */}
            <img src="/loading-mark.png" alt="" className="h-full w-full object-contain" />
          </div>
          <h1 className="font-display text-[22px] font-semibold">
            {hasMembers ? "Un último paso" : "Configurá tu perfil"}
          </h1>
          <p className="text-[13px] text-ink-soft">
            {hasMembers
              ? "Contanos tu nombre y quién te invitó al equipo."
              : "Sos la primera persona acá: quedás como líder del equipo."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="nombre" className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
              Tu nombre
            </label>
            <input
              id="nombre"
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre y apellido"
              className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] outline-none focus:border-accent"
            />
          </div>

          {hasMembers && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="referredBy" className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                ¿Quién te invitó?
              </label>
              <select
                id="referredBy"
                required
                value={referredBy}
                onChange={(e) => setReferredBy(e.target.value)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] outline-none focus:border-accent"
              >
                <option value="" disabled>
                  Elegí una persona…
                </option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {error && <p className="text-[13px] text-danger">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="mt-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-semibold text-accent-ink transition hover:brightness-105 disabled:opacity-60"
          >
            {saving ? "Guardando…" : "Empezar"}
          </button>
        </form>
      </div>
    </main>
  );
}
