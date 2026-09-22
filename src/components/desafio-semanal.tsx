"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ActividadLog, DesafioSemanal as Desafio } from "@/lib/database.types";
import { ACTIVIDADES, actividadInfo, sumarDias } from "@/lib/actividades";
import ActividadIcon from "@/components/actividad-icon";
import { fmtDate, todayLocalISO } from "@/lib/utils";
import { fireConfetti } from "@/lib/confetti";
import ProgressBar from "@/components/progress-bar";
import Modal from "@/components/modal";
import { useToast } from "@/components/toast-provider";

export const EVENTO_DESAFIO = "desafio-actualizado";

function diasEntre(a: string, b: string) {
  return Math.floor((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / 86400000);
}

/** Mis desafíos: uno o varios a la vez, cada uno corre 7 días desde la fecha que elijas. */
export default function DesafioSemanal() {
  const supabase = createClient();
  const notify = useToast();
  const hoy = todayLocalISO();
  const [userId, setUserId] = useState<string | null>(null);
  const [logs, setLogs] = useState<ActividadLog[]>([]);
  const [desafios, setDesafios] = useState<Desafio[]>([]);
  const [loading, setLoading] = useState(true);
  const [popup, setPopup] = useState(false);
  const [agregando, setAgregando] = useState(false);
  const [agregados, setAgregados] = useState<string[]>([]);
  const [form, setForm] = useState({ tipo: "presentacion", meta: "25", inicio: hoy });

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const desde = sumarDias(hoy, -6);
    const [{ data: l }, { data: d }] = await Promise.all([
      supabase
        .from("actividad_log")
        .select("*")
        .eq("owner_id", user.id)
        .gte("fecha", desde)
        .order("created_at", { ascending: false }),
      supabase
        .from("desafios_semanales")
        .select("*")
        .eq("owner_id", user.id)
        .gte("semana", desde)
        .order("semana", { ascending: true }),
    ]);
    setLogs(l ?? []);
    setDesafios(d ?? []);
    setLoading(false);
    return { userId: user.id, configurado: (d ?? []).length > 0 };
  }

  useEffect(() => {
    load().then((r) => {
      if (!r || r.configurado) return;
      try {
        const ult = window.localStorage.getItem(`desafio_popup_${r.userId}`);
        if (!ult || diasEntre(ult, hoy) >= 7) {
          window.scrollTo({ top: 0 });
          setPopup(true);
        }
      } catch {
        // sin localStorage no molestamos con el pop-up
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function posponer() {
    setPopup(false);
    setAgregados([]);
    try {
      if (userId && agregados.length === 0) window.localStorage.setItem(`desafio_popup_${userId}`, hoy);
    } catch {
      // ignorar
    }
  }

  const progreso = (d: Desafio) =>
    logs
      .filter((l) => l.tipo === d.tipo && l.fecha >= d.semana && l.fecha <= sumarDias(d.semana, 6))
      .reduce((s, l) => s + l.cantidad, 0);

  const ultimos7 = useMemo(() => {
    const m: Record<string, number> = {};
    for (const l of logs) m[l.tipo] = (m[l.tipo] ?? 0) + l.cantidad;
    return m;
  }, [logs]);

  async function sumar(tipo: string, cantidad: number) {
    if (!userId) return;
    const antes = new Map(desafios.map((d) => [d.id, progreso(d)]));
    const { error } = await supabase
      .from("actividad_log")
      .insert({ owner_id: userId, tipo, cantidad, fecha: hoy });
    if (error) {
      notify("No pudimos registrar. Probá de nuevo.", "error");
      return;
    }
    const cumplido = desafios.some(
      (d) => d.tipo === tipo && d.semana <= hoy && (antes.get(d.id) ?? 0) < d.meta && (antes.get(d.id) ?? 0) + cantidad >= d.meta,
    );
    if (cumplido) {
      fireConfetti();
      notify("¡Cumpliste un desafío! 🏆");
    }
    await load();
    window.dispatchEvent(new Event(EVENTO_DESAFIO));
  }

  async function deshacer() {
    const ultimo = logs[0];
    if (!ultimo) return;
    await supabase.from("actividad_log").delete().eq("id", ultimo.id);
    notify(`Se deshizo: ${actividadInfo(ultimo.tipo).corto} +${ultimo.cantidad}`, "info");
    await load();
    window.dispatchEvent(new Event(EVENTO_DESAFIO));
  }

  async function quitar(d: Desafio) {
    await supabase.from("desafios_semanales").delete().eq("id", d.id);
    notify("Desafío quitado", "info");
    await load();
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !Number(form.meta) || !form.inicio) return;
    const { error } = await supabase
      .from("desafios_semanales")
      .upsert(
        { owner_id: userId, semana: form.inicio, tipo: form.tipo, meta: Number(form.meta) },
        { onConflict: "owner_id,semana,tipo" },
      );
    if (error) {
      notify("No pudimos guardar el desafío. Probá de nuevo.", "error");
      return;
    }
    setAgregados((prev) => [...prev, `${form.meta} ${actividadInfo(form.tipo).corto.toLowerCase()}`]);
    setAgregando(false);
    notify("Desafío listo 💪");
    await load();
    window.dispatchEvent(new Event(EVENTO_DESAFIO));
  }

  const formDesafio = (
    <form onSubmit={guardar} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {ACTIVIDADES.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={() => setForm({ ...form, tipo: a.key })}
            className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${
              form.tipo === a.key ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft hover:bg-surface-2"
            }`}
          >
            <ActividadIcon tipo={a.key} size={14} /> {a.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Meta</label>
          <input
            type="number"
            min={1}
            value={form.meta}
            onChange={(e) => setForm({ ...form, meta: e.target.value })}
            className="input w-[90px]"
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Empieza</label>
          <input
            type="date"
            min={hoy}
            value={form.inicio}
            onChange={(e) => setForm({ ...form, inicio: e.target.value })}
            className="input"
            required
          />
        </div>
        <button type="submit" className="btn-primary">
          Agregar desafío
        </button>
      </div>
      <p className="text-[12px] text-ink-faint">Cada desafío corre 7 días desde la fecha de inicio.</p>
    </form>
  );

  if (loading) return null;

  return (
    <section className="mb-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-display text-[18px] font-semibold">🏆 Mis desafíos</h3>
        {desafios.length > 0 && (
          <button onClick={() => setAgregando((v) => !v)} className="btn-ghost text-[12px]">
            {agregando ? "Cancelar" : "+ Agregar desafío"}
          </button>
        )}
      </div>

      {desafios.length === 0 ? (
        <div className="card-accent-top rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
          <div className="text-[15px] font-semibold">Todavía no armaste tus desafíos</div>
          <p className="mb-3 mt-0.5 text-[13px] text-ink-soft">
            Elegí una o más tareas y cuántas querés hacer en los próximos 7 días.
          </p>
          {formDesafio}
        </div>
      ) : (
        <>
          {agregando && (
            <div className="mb-3 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">{formDesafio}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {desafios.map((d) => {
              const info = actividadInfo(d.tipo);
              const actual = progreso(d);
              const faltan = Math.max(0, d.meta - actual);
              const pct = Math.min(100, Math.round((actual / d.meta) * 100));
              const futuro = d.semana > hoy;
              return (
                <div key={d.id} className="card-accent-top rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow)]">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[15px] font-semibold">
                        <ActividadIcon tipo={d.tipo} /> {d.meta} {info.corto.toLowerCase()}
                      </div>
                      <div className="text-[12px] text-ink-faint">
                        {futuro
                          ? `Empieza el ${fmtDate(d.semana)}`
                          : `Hasta el ${fmtDate(sumarDias(d.semana, 6))}`}
                      </div>
                    </div>
                    <button onClick={() => quitar(d)} className="flex-none text-[11px] font-semibold text-ink-faint hover:text-danger">
                      Quitar
                    </button>
                  </div>
                  <ProgressBar pct={pct} />
                  <div className="mt-1.5 flex items-center justify-between text-[13px]">
                    <span className="num font-semibold">
                      {actual}/{d.meta}
                    </span>
                    <span className={faltan === 0 && !futuro ? "font-semibold text-success" : "text-ink-soft"}>
                      {futuro ? "Todavía no empezó" : faltan === 0 ? "¡Cumplido! 🎉" : `Te faltan ${faltan}`}
                    </span>
                  </div>
                  {!futuro && (
                    <div className="mt-2.5 flex gap-2">
                      <button onClick={() => sumar(d.tipo, 1)} className="btn-primary flex-1 py-1 text-[12px]">
                        +1
                      </button>
                      <button onClick={() => sumar(d.tipo, 5)} className="btn-ghost flex-1 py-1 text-[12px]">
                        +5
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      <details className="disclosure mt-3 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-semibold text-ink-soft">
          Registrar otras actividades (cuentan para los rankings)
        </summary>
        <div className="flex flex-col border-t border-line">
          {ACTIVIDADES.map((a) => (
            <div key={a.key} className="flex items-center gap-3 border-t border-line px-4 py-2 first:border-t-0">
              <ActividadIcon tipo={a.key} />
              <span className="flex-1 text-[13px] font-semibold">{a.label}</span>
              <span className="num w-8 text-right text-[13px] text-ink-soft" title="Últimos 7 días">
                {ultimos7[a.key] ?? 0}
              </span>
              <button onClick={() => sumar(a.key, 1)} className="btn-primary px-3 py-1 text-[12px]">
                +1
              </button>
              <button onClick={() => sumar(a.key, 5)} className="btn-ghost px-3 py-1 text-[12px]">
                +5
              </button>
            </div>
          ))}
          <div className="border-t border-line px-4 py-2 text-right">
            <button onClick={deshacer} disabled={logs.length === 0} className="text-[12px] font-semibold text-ink-faint hover:text-ink">
              Deshacer última carga
            </button>
          </div>
        </div>
      </details>

      <Modal open={popup} title="Tus desafíos de la semana" onClose={posponer} align="top">
        <p className="mb-3 text-[13px] text-ink-soft">
          Elegí una o más tareas y una meta. Podés empezar hoy o en otra fecha. Este aviso vuelve a los 7 días.
        </p>
        {agregados.length > 0 && (
          <ul className="mb-3 flex flex-col gap-1 text-[13px] font-semibold text-success">
            {agregados.map((a, i) => (
              <li key={i}>✓ {a}</li>
            ))}
          </ul>
        )}
        {formDesafio}
        <button onClick={posponer} className="mt-3 w-full rounded-lg py-2 text-center text-[13px] font-semibold text-ink-soft hover:bg-surface-2">
          {agregados.length > 0 ? "Listo" : "Ahora no"}
        </button>
      </Modal>
    </section>
  );
}
