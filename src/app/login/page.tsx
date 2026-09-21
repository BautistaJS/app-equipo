"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function traducirError(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "El email o la contraseña no coinciden. Revisalos y probá de nuevo.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Ya hay una cuenta con ese email. Probá iniciar sesión.";
  if (m.includes("password") && m.includes("6")) return "La contraseña tiene que tener al menos 6 caracteres.";
  if (m.includes("email not confirmed")) return "Todavía falta confirmar tu email. Revisá tu bandeja de entrada.";
  if (m.includes("rate limit") || m.includes("too many")) return "Hiciste muchos intentos seguidos. Esperá un momento y probá de nuevo.";
  if (m.includes("fetch") || m.includes("network")) return "No hay conexión. Revisá tu internet y probá de nuevo.";
  return "No pudimos completar la acción. Probá de nuevo en un momento.";
}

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
      setError(traducirError(error.message));
      return;
    }

    router.push(mode === "signin" ? "/dashboard" : "/onboarding");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-bg px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--brand-gradient)" }}
      />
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
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent p-2.5 shadow-[var(--shadow-lift)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo local en /public */}
            <img src="/loading-mark.png" alt="" className="h-full w-full object-contain" />
          </div>
          <h1 className="font-display text-[26px] font-semibold">NEXT LEVEL</h1>
          <p className="text-[13px] text-ink-soft">
            {mode === "signin" ? "Bienvenido de vuelta. Es hora de seguir creciendo." : "Sumate al equipo y empezá a crecer."}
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
              className="input"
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
              className="input"
            />
          </div>

          {error && <p className="text-[13px] text-danger">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary mt-2 w-full disabled:opacity-60"
          >
            {loading ? "Un momento…" : mode === "signin" ? "Entrar" : "Crear cuenta"}
          </button>
        </form>
        <p className="mt-6 text-center text-[12px] text-ink-faint">Crecimiento · Visión · Equipo</p>
      </div>
    </main>
  );
}
