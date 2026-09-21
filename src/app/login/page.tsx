"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const action =
      mode === "signin"
        ? supabase.auth.signInWithPassword({ email, password })
        : supabase.auth.signUp({ email, password });

    const { error } = await action;
    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    router.push(mode === "signin" ? "/dashboard" : "/onboarding");
    router.refresh();
  }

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
          <h1 className="font-display text-[22px] font-semibold">NEXT LEVEL</h1>
          <p className="text-[13px] text-ink-soft">
            {mode === "signin" ? "Entrá con tu cuenta." : "Creá tu cuenta para empezar."}
          </p>
        </div>

        <div className="mb-5 flex rounded-lg bg-surface-2 p-1 text-[13px] font-semibold">
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`flex-1 rounded-md py-2 transition ${mode === "signin" ? "bg-surface text-accent shadow-sm" : "text-ink-soft"}`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`flex-1 rounded-md py-2 transition ${mode === "signup" ? "bg-surface text-accent shadow-sm" : "text-ink-soft"}`}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] outline-none focus:border-accent"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] outline-none focus:border-accent"
            />
          </div>

          {error && <p className="text-[13px] text-danger">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-semibold text-accent-ink transition hover:brightness-105 disabled:opacity-60"
          >
            {loading ? "Un momento…" : mode === "signin" ? "Entrar" : "Crear cuenta"}
          </button>
        </form>
      </div>
    </main>
  );
}
