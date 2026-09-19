"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ActividadLog, DesafioSemanaRow, DesafioSemanal } from "@/lib/database.types";
import { ACTIVIDADES, actividadInfo, lunesDeLaSemana, sumarDias } from "@/lib/actividades";
import { todayLocalISO } from "@/lib/utils";
import { fireConfetti } from "@/lib/confetti";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import ProgressBar from "@/components/progress-bar";
import EmptyState from "@/components/empty-state";
import Modal from "@/components/modal";
import { useToast } from "@/components/toast-provider";

const MEDALLAS = ["🥇", "🥈", "🥉"];

function rangoLabel(lunes: string) {
  const a = new Date(lunes + "T00:00:00");
  const b = new Date(sumarDias(lunes, 6) + "T00:00:00");
  const f = (d: Date) => d.toLocaleDateString("es-AR", { day: "numeric", month: "long" });
  return `${f(a)} al ${f(b)}`;
}

export default function DesafioSemanal() {
  const supabase = createClient();
  const notify = useToast();
  const lunes = useMemo(() => lunesDeLaSemana(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [logs, setLogs] = useState<ActividadLog[]>([]);
  const [desafio, setDesafio] = useState<DesafioSemanal | null>(null);
  const [filas, setFilas] = useState<DesafioSemanaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [eligiendo, setEligiendo] = useState(false);
  const [form, setForm] = useState<{ tipo: string; meta: string }>({ tipo: "presentacion", meta: "25" });
  const [popup, setPopup] = useState(false);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const [{ data: l }, { data: d }, { data: r }] = await Promise.all([
      supabase.from("actividad_log").select("*").eq("owner_id", user.id).gte("fecha", lunes).lte("fecha", sumarDias(lunes, 6)).order("created_at", { ascending: false }),
      supabase.from("desafios_semanales").select("*").eq("owner_id", user.id).eq("semana", lunes).maybeSingle(),
      supabase.rpc("desafio_semana", { p_semana: lunes }),
    ]);
    setLogs(l ?? []);
    setDesafio(d ?? null);
    setFilas(r ?? []);
    setLoading(false);
    if (!d) {
      try {
        if (!window.localStorage.getItem(`desafio_popup_${user.id}_${lunes}`)) setPopup(true);
      } catch {
        // sin localStorage no molestamos con el pop-up
      }
    }
  }

  function cerrarPopup() {
    setPopup(false);
    try {
      if (userId) window.localStorage.setItem(`desafio_popup_${userId}_${lunes}`, "1");
    } catch {
      // ignorar
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const porTipo = useMemo(() => {
    const m: Record<string, number> = {};
    for (const l of logs) m[l.tipo] = (m[l.tipo] ?? 0) + l.cantidad;
    return m;
  }, [logs]);

  const actual = desafio ? (porTipo[desafio.tipo] ?? 0) : 0;
  const faltan = desafio ? Math.max(0, desafio.meta - actual) : 0;

  async function sumar(tipo: string, cantidad: number) {
    if (!userId) return;
    const antes = desafio ? (porTipo[desafio.tipo] ?? 0) : 0;
    const { error } = await supabase
      .from("actividad_log")
      .insert({ owner_id: userId, tipo, cantidad, fecha: todayLocalISO() });
    if (error) {
      notify("No se pudo registrar", "error");
      return;
    }
    if (desafio && tipo === desafio.tipo && antes < desafio.meta && antes + cantidad >= desafio.meta) {
      fireConfetti();
      notify("¡Cumpliste tu desafío de la semana! 🏆");
    }
    await load();
  }

  async function deshacer() {
    const ultimo = logs[0];
    if (!ultimo) return;
    await supabase.from("actividad_log").delete().eq("id", ultimo.id);
    notify(`Se deshizo: ${actividadInfo(ultimo.tipo).corto} +${ultimo.cantidad}`, "info");
    await load();
  }

  async function guardarDesafio(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !Number(form.meta)) return;
    const { error } = await supabase
      .from("desafios_semanales")
      .upsert({ owner_id: userId, semana: lunes, tipo: form.tipo, meta: Number(form.meta) }, { onConflict: "owner_id,semana" });
    if (error) {
      notify("No se pudo guardar el desafío", "error");
      return;
    }
    setEligiendo(false);
    cerrarPopup();
    notify("Desafío de la semana listo 💪");
    await load();
  }

  const top = (valor: (r: DesafioSemanaRow) => number, n = 5) =>
    filas
      .filter((r) => valor(r) > 0)
      .sort((a, b) => valor(b) - valor(a) || a.nombre.localeCompare(b.nombre))
      .slice(0, n);

  const rankings = [
    { medalla: "🥇", titulo: "Ranking de actividad", unidad: "acciones", valor: (r: DesafioSemanaRow) => r.total },
    { medalla: "🥈", titulo: "Ranking de nuevos clientes", unidad: "clientes", valor: (r: DesafioSemanaRow) => r.nuevos_clientes },
    { medalla: "🥉", titulo: "Ranking de seguimiento", unidad: "seguimientos", valor: (r: DesafioSemanaRow) => r.seguimientos },
  ];

  const premios = [
    { emoji: "🔥", titulo: "Más seguimientos", unidad: "seguimientos", valor: (r: DesafioSemanaRow) => r.seguimientos },
    { emoji: "🎯", titulo: "Más presentaciones", unidad: "presentaciones", valor: (r: DesafioSemanaRow) => r.presentaciones },
    { emoji: "📲", titulo: "Más conversaciones", unidad: "conversaciones", valor: (r: DesafioSemanaRow) => r.conversaciones },
    { emoji: "💎", titulo: "Mejor constancia", unidad: "días activos", valor: (r: DesafioSemanaRow) => r.dias_activos },
    { emoji: "🚀", titulo: "Mayor crecimiento", unidad: "más que la semana anterior", valor: (r: DesafioSemanaRow) => r.total - r.total_prev },
  ];

  if (loading) return null;

  const formDesafio = (
          <form onSubmit={guardarDesafio} className="flex flex-col gap-3">
    <div>
      <div className="text-[15px] font-semibold">🏆 Armá tu desafío de la semana</div>
      <p className="mt-0.5 text-[12.5px] text-ink-soft">Elegí una tarea y cuántas querés hacer esta semana.</p>
    </div>
    <div className="flex flex-wrap gap-2">
      {ACTIVIDADES.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={() => setForm({ ...form, tipo: a.key })}
          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${
            form.tipo === a.key ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft hover:bg-surface-2"
          }`}
        >
          {a.emoji} {a.label}
        </button>
      ))}
    </div>
    <div className="flex items-end gap-2.5">
      <div className="flex flex-col gap-1.5">
        <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">Meta</label>
        <input
          type="number"
          min={1}
          value={form.meta}
          onChange={(e) => setForm({ ...form, meta: e.target.value })}
          className="input w-[110px]"
          required
        />
      </div>
      <button type="submit" className="btn-primary">
        Empezar desafío
      </button>
      {eligiendo && (
        <button type="button" onClick={() => setEligiendo(false)} className="btn-ghost">
          Cancelar
        </button>
      )}
    </div>
  </form>
  );

  const info = desafio ? actividadInfo(desafio.tipo) : null;
  const pct = desafio ? Math.min(100, Math.round((actual / desafio.meta) * 100)) : 0;

  return (
    <section className="mb-2">
      <div className="mb-3">
        <h3 className="font-display text-[20px] font-semibold">🏆 Desafío semanal</h3>
        <div className="mt-0.5 text-[12.5px] text-ink-soft">Semana del {rangoLabel(lunes)} · los rankings arrancan de cero cada lunes</div>
      </div>

      <div className="card-accent-top mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        {desafio && info && !eligiendo ? (
          <>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">🏆 Tu desafío</div>
                <div className="text-[18px] font-semibold">
                  Meta: {desafio.meta} {info.corto.toLowerCase()}
                </div>
              </div>
              <button
                onClick={() => {
                  setForm({ tipo: desafio.tipo, meta: String(desafio.meta) });
                  setEligiendo(true);
                }}
                className="btn-ghost flex-none text-[12px]"
              >
                Cambiar
              </button>
            </div>
            <ProgressBar pct={pct} />
            <div className="mt-2 flex items-center justify-between text-[13px]">
              <span className="num font-semibold">
                {actual}/{desafio.meta}
              </span>
              <span className={faltan === 0 ? "font-semibold text-success" : "text-ink-soft"}>
                {faltan === 0 ? "¡Desafío cumplido! 🎉" : `Te faltan ${faltan}`}
              </span>
            </div>
          </>
        ) : (
          formDesafio
        )}
      </div>

      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex items-center justify-between gap-2 border-b border-line p-[18px]">
          <div>
            <h3 className="text-[15px] font-semibold">Registrá lo que hiciste</h3>
            <div className="mt-0.5 text-[12px] text-ink-soft">Sumá cada vez que completás una — cuenta para la semana</div>
          </div>
          <button onClick={deshacer} disabled={logs.length === 0} className="btn-ghost flex-none text-[12px]">
            Deshacer última
          </button>
        </div>
        <div className="flex flex-col">
          {ACTIVIDADES.map((a) => (
            <div key={a.key} className="flex items-center gap-3 border-t border-line px-[18px] py-2.5 first:border-t-0">
              <span className="text-[18px]">{a.emoji}</span>
              <span className="flex-1 text-[13.5px] font-semibold">{a.label}</span>
              <span className="num w-8 text-right text-[13px] text-ink-soft">{porTipo[a.key] ?? 0}</span>
              <button onClick={() => sumar(a.key, 1)} className="btn-primary px-3 py-1 text-[12px]">
                +1
              </button>
              <button onClick={() => sumar(a.key, 5)} className="btn-ghost px-3 py-1 text-[12px]">
                +5
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {rankings.map((rk) => {
          const lista = top(rk.valor);
          return (
            <div key={rk.titulo} className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="text-[14.5px] font-semibold">
                  {rk.medalla} {rk.titulo}
                </h3>
              </div>
              {lista.length === 0 ? (
                <EmptyState variant="chart" title="Todavía nadie esta semana" />
              ) : (
                lista.map((r, i) => (
                  <div key={r.member_id} className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0">
                    <span className="w-5 flex-none text-center text-[13px]">{MEDALLAS[i] ?? i + 1}</span>
                    <ProfileLink id={r.member_id} className="flex min-w-0 flex-1 items-center gap-2">
                      <Avatar nombre={r.nombre} url={r.avatar_url} size={22} />
                      <span className="truncate text-[13px] font-semibold">{r.nombre}</span>
                    </ProfileLink>
                    <span className="num flex-none text-[12.5px] text-ink-soft">
                      {rk.valor(r)} {rk.unidad}
                    </span>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      <div className="mb-2">
        <h3 className="text-[16px] font-semibold">Premios por conducta</h3>
        <p className="mt-0.5 text-[12.5px] text-ink-soft">
          No todo es quién vendió más — cualquiera puede ganar uno, aunque recién esté arrancando.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {premios.map((p) => {
          const ganador = top(p.valor, 1)[0];
          const mio = filas.find((r) => r.member_id === userId);
          return (
            <div key={p.titulo} className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <div className="mb-2 text-[14px] font-semibold">
                {p.emoji} {p.titulo}
              </div>
              {ganador ? (
                <ProfileLink id={ganador.member_id} className="flex items-center gap-2">
                  <Avatar nombre={ganador.nombre} url={ganador.avatar_url} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold">{ganador.nombre}</span>
                    <span className="num block text-[12px] text-ink-soft">
                      {p.valor(ganador)} {p.unidad}
                    </span>
                  </span>
                </ProfileLink>
              ) : (
                <p className="text-[12.5px] text-ink-faint">Todavía sin ganador — puede ser vos.</p>
              )}
              {mio && (
                <div className="mt-2.5 border-t border-line pt-2 text-[11.5px] text-ink-faint">
                  Vos: {Math.max(0, p.valor(mio))} {p.unidad}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Modal open={popup} title="Tu desafío de la semana" onClose={cerrarPopup}>
        <p className="mb-3 text-[12.5px] text-ink-soft">
          Empieza una semana nueva: elegí una tarea y una meta. Aparece una vez por semana.
        </p>
        {formDesafio}
        <button onClick={cerrarPopup} className="mt-3 w-full text-center text-[12px] font-semibold text-ink-faint">
          Ahora no
        </button>
      </Modal>
    </section>
  );
}
