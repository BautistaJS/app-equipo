"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/database.types";
import { Skeleton } from "@/components/skeleton";
import Avatar from "@/components/avatar";
import { Search } from "lucide-react";

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();

  const [checking, setChecking] = useState(true);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [nombre, setNombre] = useState("");
  const [referredBy, setReferredBy] = useState("");
  const [busquedaInvitador, setBusquedaInvitador] = useState("");
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPicker(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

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
      <main className="flex min-h-[100dvh] items-center justify-center bg-bg px-6">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-lift)]">
          <Skeleton className="mx-auto mb-6 h-14 w-14 rounded-2xl" />
          <Skeleton className="mb-4 h-10 w-full rounded-lg" />
          <Skeleton className="mb-1.5 h-3 w-16" />
          <Skeleton className="mb-4 h-9 w-full" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </main>
    );
  }

  const hasMembers = profiles.length > 0;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg px-6">
      <svg
        viewBox="0 0 800 400"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[45vh] w-full text-accent"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 210 L70 140 L150 190 L230 90 L320 170 L400 60 L480 150 L570 100 L650 180 L730 110 L800 160 L800 400 L0 400 Z"
          fill="currentColor"
          opacity="0.045"
        />
        <path
          d="M0 300 L90 240 L170 290 L260 210 L340 280 L430 220 L520 290 L610 230 L700 280 L800 250 L800 400 L0 400 Z"
          fill="currentColor"
          opacity="0.08"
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
            <div ref={pickerRef} className="relative flex flex-col gap-1.5">
              <label htmlFor="referredBy" className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                ¿Quién te invitó?
              </label>
              {(() => {
                const elegido = profiles.find((p) => p.id === referredBy) ?? null;
                return (
                  <button
                    id="referredBy"
                    type="button"
                    onClick={() => setPicker((v) => !v)}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-left text-[13px] outline-none focus:border-accent"
                  >
                    {elegido ? (
                      <>
                        <Avatar nombre={elegido.nombre} url={elegido.avatar_url} size={20} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{elegido.nombre}</span>
                      </>
                    ) : (
                      <>
                        <Search size={14} strokeWidth={2} className="flex-none text-ink-faint" />
                        <span className="flex-1 text-ink-faint">Elegí una persona…</span>
                      </>
                    )}
                  </button>
                );
              })()}
              {picker && (
                <div className="absolute top-full z-10 mt-1 w-full overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-lift)]">
                  <input
                    autoFocus
                    value={busquedaInvitador}
                    onChange={(e) => setBusquedaInvitador(e.target.value)}
                    placeholder="Buscar por nombre…"
                    className="w-full border-b border-line bg-transparent px-3 py-2 text-[13px] outline-none"
                  />
                  <div className="max-h-[220px] overflow-y-auto">
                    {profiles
                      .filter((p) => p.nombre.toLowerCase().includes(busquedaInvitador.trim().toLowerCase()))
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setReferredBy(p.id);
                            setPicker(false);
                            setBusquedaInvitador("");
                          }}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-surface-2 ${
                            referredBy === p.id ? "bg-accent-soft text-accent" : ""
                          }`}
                        >
                          <Avatar nombre={p.nombre} url={p.avatar_url} size={22} />
                          <span className="truncate font-semibold">{p.nombre}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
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
