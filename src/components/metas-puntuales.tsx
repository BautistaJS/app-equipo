"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { MetaPuntual, MetaPuntualAporte, Profile } from "@/lib/database.types";
import { useToast } from "@/components/toast-provider";
import ProgressBar from "@/components/progress-bar";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import { fmtDate } from "@/lib/utils";
import { fireConfetti } from "@/lib/confetti";
import { celebrarAporteMeta } from "@/lib/celebrations";

type Miembro = Pick<Profile, "id" | "nombre" | "avatar_url">;

const VACIO = { titulo: "", emoji: "🎯", objetivo: "", fecha_limite: "" };

export default function MetasPuntuales({ me, miembros }: { me: Profile; miembros: Miembro[] }) {
  const supabase = createClient();
  const notify = useToast();
  const [metas, setMetas] = useState<MetaPuntual[]>([]);
  const [aportes, setAportes] = useState<MetaPuntualAporte[]>([]);
  const [form, setForm] = useState(VACIO);
  const [editId, setEditId] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, string>>({});

  const cargar = useCallback(async () => {
    const [{ data: m }, { data: a }] = await Promise.all([
      supabase.from("metas_puntuales").select("*").order("created_at", { ascending: false }),
      supabase.from("metas_puntuales_aportes").select("*"),
    ]);
    setMetas(m ?? []);
    setAportes(a ?? []);
  }, [supabase]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const objetivo = Number(form.objetivo);
    if (!form.titulo.trim() || !objetivo || objetivo <= 0) return;
    const datos = {
      titulo: form.titulo.trim(),
      emoji: form.emoji.trim() || "🎯",
      objetivo,
      fecha_limite: form.fecha_limite || null,
    };
    const { error } = editId
      ? await supabase.from("metas_puntuales").update(datos).eq("id", editId)
      : await supabase.from("metas_puntuales").insert({ ...datos, created_by: me.id });
    if (error) {
      notify("No pudimos guardar la meta. Probá de nuevo.", "error");
      return;
    }
    notify(editId ? "Meta actualizada" : "Meta creada");
    setForm(VACIO);
    setEditId(null);
    setAbierto(false);
    cargar();
  }

  function editar(m: MetaPuntual) {
    setForm({ titulo: m.titulo, emoji: m.emoji, objetivo: String(m.objetivo), fecha_limite: m.fecha_limite ?? "" });
    setEditId(m.id);
    setAbierto(true);
  }

  async function quitar(m: MetaPuntual) {
    if (!confirm(`¿Quitar la meta "${m.titulo}"? Se borran también los aportes.`)) return;
    const { error } = await supabase.from("metas_puntuales").delete().eq("id", m.id);
    if (error) {
      notify("No pudimos quitar la meta. Probá de nuevo.", "error");
      return;
    }
    notify("Meta quitada");
    cargar();
  }

  async function sumar(m: MetaPuntual, antes: number) {
    const cantidad = Number(cantidades[m.id]);
    if (!cantidad || cantidad <= 0) return;
    const { error } = await supabase
      .from("metas_puntuales_aportes")
      .insert({ meta_id: m.id, owner_id: me.id, cantidad });
    if (error) {
      notify("No pudimos sumar. Probá de nuevo.", "error");
      return;
    }
    setCantidades({ ...cantidades, [m.id]: "" });
    const completada = antes < m.objetivo && antes + cantidad >= m.objetivo;
    if (completada) {
      fireConfetti();
      notify(`¡Meta cumplida: ${m.titulo}! 🎉`);
    } else {
      notify(`Sumaste ${cantidad} a ${m.titulo}`);
    }
    celebrarAporteMeta(me.nombre, cantidad, m.titulo, m.emoji, completada);
    cargar();
  }

  async function deshacer(id: string) {
    const { error } = await supabase.from("metas_puntuales_aportes").delete().eq("id", id);
    if (error) notify("No pudimos deshacer. Probá de nuevo.", "error");
    else cargar();
  }

  if (metas.length === 0 && !me.is_admin) return null;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-[18px]">
        <div>
          <h3 className="text-[15px] font-semibold">🎯 Metas puntuales</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">
            Objetivos con nombre propio para un evento, una presentación, etc. Todos suman.
          </div>
        </div>
        {me.is_admin && (
          <button
            className="btn-primary"
            onClick={() => {
              setForm(VACIO);
              setEditId(null);
              setAbierto((v) => !v);
            }}
          >
            {abierto && !editId ? "Cancelar" : "+ Nueva meta"}
          </button>
        )}
      </div>
      <div className="p-[18px]">
        {me.is_admin && abierto && (
          <form onSubmit={guardar} className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-line p-3">
            <div className="flex w-16 flex-col gap-1.5">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Ícono</label>
              <input className="input text-center" maxLength={4} value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} />
            </div>
            <div className="flex min-w-[180px] flex-1 flex-col gap-1.5">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Nombre</label>
              <input className="input" placeholder="Ej: Invitados a la presentación del sábado" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
            </div>
            <div className="flex w-28 flex-col gap-1.5">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Objetivo</label>
              <input type="number" min={1} className="input" placeholder="30" value={form.objetivo} onChange={(e) => setForm({ ...form, objetivo: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Fecha límite (opcional)</label>
              <input type="date" className="input" value={form.fecha_limite} onChange={(e) => setForm({ ...form, fecha_limite: e.target.value })} />
            </div>
            <button type="submit" className="btn-primary">{editId ? "Guardar cambios" : "Crear meta"}</button>
          </form>
        )}
        {metas.length === 0 ? (
          <div className="text-[13px] text-ink-soft">Todavía no hay metas puntuales. Creá la primera con “+ Nueva meta”.</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {metas.map((m) => {
              const propios = aportes.filter((a) => a.meta_id === m.id);
              const actual = propios.reduce((s, a) => s + a.cantidad, 0);
              const pct = Math.min(100, Math.round((actual / m.objetivo) * 100));
              const porPersona = miembros
                .map((p) => ({ p, n: propios.filter((a) => a.owner_id === p.id).reduce((s, a) => s + a.cantidad, 0) }))
                .filter((r) => r.n > 0)
                .sort((a, b) => b.n - a.n);
              const misAportes = propios.filter((a) => a.owner_id === me.id);
              const vencida = m.fecha_limite && m.fecha_limite < new Date().toISOString().slice(0, 10) && actual < m.objetivo;
              return (
                <div key={m.id} className="card-hover rounded-lg border border-line p-3.5">
                  <div className="mb-1.5 flex items-start justify-between gap-2">
                    <div className="font-semibold">
                      {m.emoji} {m.titulo}
                      {m.fecha_limite && (
                        <div className={`text-[12px] font-normal ${vencida ? "text-danger" : "text-ink-soft"}`}>
                          {vencida ? "Venció el " : "Hasta el "}
                          {fmtDate(m.fecha_limite)}
                        </div>
                      )}
                    </div>
                    {me.is_admin && (
                      <span className="flex flex-none gap-1.5 text-[12px] font-medium">
                        <button type="button" onClick={() => editar(m)} className="text-accent hover:underline">Editar</button>
                        <button type="button" onClick={() => quitar(m)} className="text-danger hover:underline">Quitar</button>
                      </span>
                    )}
                  </div>
                  <ProgressBar pct={pct} />
                  <div className="mt-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-ink-soft">{actual} de {m.objetivo}</span>
                    <span className="num font-semibold text-accent">{pct}%</span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sumar(m, actual);
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="number"
                      min={1}
                      className="input w-24"
                      placeholder="Ej: 3"
                      value={cantidades[m.id] ?? ""}
                      onChange={(e) => setCantidades({ ...cantidades, [m.id]: e.target.value })}
                    />
                    <button type="submit" className="btn-primary">Sumar</button>
                    {misAportes.length > 0 && (
                      <button type="button" className="btn-ghost" onClick={() => deshacer(misAportes[misAportes.length - 1].id)}>
                        Deshacer
                      </button>
                    )}
                  </form>
                  {porPersona.length > 0 && (
                    <div className="mt-3 flex flex-col gap-1 border-t border-line pt-2.5">
                      {porPersona.map(({ p, n }) => (
                        <div key={p.id} className="flex items-center gap-2">
                          <ProfileLink id={p.id} className="flex min-w-0 flex-1 items-center gap-2">
                            <Avatar nombre={p.nombre} url={p.avatar_url} size={20} />
                            <span className="truncate text-[12px]">{p.nombre}</span>
                          </ProfileLink>
                          <span className="num text-[12px] font-semibold text-ink-soft">{n}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
