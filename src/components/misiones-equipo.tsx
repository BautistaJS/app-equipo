"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { MisionConProgreso, MisionTipo } from "@/lib/database.types";
import { ACTIVIDADES } from "@/lib/actividades";
import { fmtDate, todayLocalISO } from "@/lib/utils";
import ProgressBar from "@/components/progress-bar";
import { useToast } from "@/components/toast-provider";
import { EVENTO_DESAFIO } from "@/components/desafio-semanal";
import { Rocket } from "lucide-react";

const TIPOS: { key: MisionTipo; label: string; emoji: string }[] = [
  ...ACTIVIDADES.map((a) => ({ key: a.key as MisionTipo, label: a.label, emoji: a.emoji })),
  { key: "clientes_nuevos", label: "Clientes nuevos cargados", emoji: "📇" },
  { key: "calificados", label: "Clientes calificados", emoji: "🏅" },
];

const PERIODOS: { key: "semana" | "mes" | "sprint"; label: string; dias: number }[] = [
  { key: "semana", label: "Semanal (7 días)", dias: 7 },
  { key: "mes", label: "Mensual (30 días)", dias: 30 },
  { key: "sprint", label: "Sprint (48 horas)", dias: 2 },
];

function tipoInfo(tipo: string) {
  return TIPOS.find((t) => t.key === tipo) ?? { key: tipo, label: tipo, emoji: "✅" };
}

/** Misiones que el admin arma para todo el equipo (no privadas, como los desafíos
 * personales) — progreso calculado en vivo, sin tabla de avance propia. */
export default function MisionesEquipo({ isAdmin }: { isAdmin: boolean }) {
  const supabase = createClient();
  const notify = useToast();
  const [misiones, setMisiones] = useState<MisionConProgreso[]>([]);
  const [loading, setLoading] = useState(true);
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [form, setForm] = useState({ titulo: "", tipo: "presentacion" as MisionTipo, objetivo: "", periodo: "semana" as "semana" | "mes" | "sprint", premio: "" });

  async function load() {
    const { data } = await supabase.rpc("misiones_activas_con_progreso");
    setMisiones(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    window.addEventListener(EVENTO_DESAFIO, load);
    return () => window.removeEventListener(EVENTO_DESAFIO, load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const objetivo = Number(form.objetivo);
    if (!form.titulo.trim() || !objetivo || objetivo <= 0) return;
    setGuardando(true);
    const periodo = PERIODOS.find((p) => p.key === form.periodo)!;
    const hoy = todayLocalISO();
    const fin = new Date(hoy + "T00:00:00");
    fin.setDate(fin.getDate() + periodo.dias - 1);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("misiones_equipo").insert({
      titulo: form.titulo.trim(),
      tipo: form.tipo,
      objetivo,
      periodo: form.periodo,
      fecha_inicio: hoy,
      fecha_fin: fin.toISOString().slice(0, 10),
      premio: form.premio.trim() || null,
      created_by: user.id,
    });
    setGuardando(false);
    if (error) {
      notify("No pudimos crear la misión. Probá de nuevo.", "error");
      return;
    }
    notify("Misión creada 🚀");
    setForm({ titulo: "", tipo: "presentacion", objetivo: "", periodo: "semana", premio: "" });
    setAbierto(false);
    load();
  }

  if (loading) return null;
  if (misiones.length === 0 && !isAdmin) return null;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
          <Rocket size={16} strokeWidth={2} /> Centro de misiones
        </h3>
        {isAdmin && (
          <button type="button" onClick={() => setAbierto((v) => !v)} className="text-[12px] font-semibold text-accent">
            {abierto ? "Cancelar" : "+ Nueva misión"}
          </button>
        )}
      </div>

      {abierto && (
        <form onSubmit={crear} className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-line p-3">
          <div className="flex min-w-[160px] flex-1 flex-col gap-1.5">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Título</label>
            <input
              className="input"
              placeholder="Ej: Sprint de presentaciones"
              value={form.titulo}
              onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Tipo</label>
            <select className="input" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as MisionTipo })}>
              {TIPOS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.emoji} {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex w-24 flex-col gap-1.5">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Objetivo</label>
            <input type="number" min={1} className="input" placeholder="50" value={form.objetivo} onChange={(e) => setForm({ ...form, objetivo: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Duración</label>
            <select className="input" value={form.periodo} onChange={(e) => setForm({ ...form, periodo: e.target.value as typeof form.periodo })}>
              {PERIODOS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-[140px] flex-1 flex-col gap-1.5">
            <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Premio (opcional)</label>
            <input className="input" placeholder="Ej: Cena de equipo" value={form.premio} onChange={(e) => setForm({ ...form, premio: e.target.value })} />
          </div>
          <button type="submit" disabled={guardando} className="btn-primary">
            {guardando ? "Creando…" : "Crear misión"}
          </button>
        </form>
      )}

      {misiones.length === 0 ? (
        <p className="text-[13px] text-ink-soft">Sin misiones activas por ahora.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {misiones.map((m) => {
            const info = tipoInfo(m.tipo);
            const pct = Math.min(100, Math.round((m.total / m.objetivo) * 100));
            return (
              <div key={m.id} className="rounded-lg border border-line p-3.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">
                    {info.emoji} {m.titulo}
                  </div>
                  <span className="text-[11px] text-ink-faint">Hasta el {fmtDate(m.fecha_fin)}</span>
                </div>
                <ProgressBar pct={pct} />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[12px]">
                  <span className="text-ink-soft">
                    {m.total} de {m.objetivo} · {m.participantes} persona{m.participantes === 1 ? "" : "s"} participando
                  </span>
                  <span className="num font-semibold text-accent">{pct}%</span>
                </div>
                <div className="mt-1 text-[12px] text-ink-faint">
                  Tu aporte: <span className="num font-semibold text-ink">{m.mio}</span>
                  {m.premio && (
                    <>
                      {" "}
                      · 🎁 <span className="font-semibold">{m.premio}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
