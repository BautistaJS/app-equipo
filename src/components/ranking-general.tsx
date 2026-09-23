"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { TeamPuntosMesRow } from "@/lib/database.types";
import { nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import { currentMonthKey, monthLabel } from "@/lib/utils";
import Podio from "@/components/podio";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import NivelEmblem from "@/components/nivel-emblem";
import { useToast } from "@/components/toast-provider";
import { Trophy } from "lucide-react";

/**
 * Ranking general del equipo: no es el semanal por categoría (ese arranca de
 * cero cada lunes) — este suma TODO lo que da puntos (calificados, constancia,
 * combos, invitados) pero arranca de cero cada MES. El top 3 puede tener
 * premio, definido por un admin.
 */
export default function RankingGeneral({ isAdmin }: { isAdmin: boolean }) {
  const supabase = createClient();
  const notify = useToast();
  const mk = currentMonthKey();
  const [puntos, setPuntos] = useState<TeamPuntosMesRow[]>([]);
  const [nivelPuntos, setNivelPuntos] = useState<Record<string, number>>({});
  const [premios, setPremios] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<Record<number, string>>({ 1: "", 2: "", 3: "" });
  const [guardando, setGuardando] = useState(false);

  async function load() {
    const [{ data: puntosData }, { data: premiosData }, { data: nivelData }] = await Promise.all([
      supabase.rpc("team_puntos_mes", { target_month: mk }),
      supabase.from("premios_podio").select("*"),
      supabase.rpc("team_puntos"),
    ]);
    setPuntos(puntosData ?? []);
    setNivelPuntos(Object.fromEntries((nivelData ?? []).map((r) => [r.member_id, r.puntos])));
    const mapa = Object.fromEntries((premiosData ?? []).map((p) => [p.puesto, p.premio ?? ""]));
    setPremios(mapa);
    setForm({ 1: mapa[1] ?? "", 2: mapa[2] ?? "", 3: mapa[3] ?? "" });
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function guardarPremios(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id ?? null;
    const filas = [1, 2, 3].map((puesto) => ({
      puesto: puesto as 1 | 2 | 3,
      premio: form[puesto]?.trim() || null,
      updated_by: uid,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("premios_podio").upsert(filas, { onConflict: "puesto" });
    setGuardando(false);
    if (error) {
      notify("No pudimos guardar los premios. Probá de nuevo.", "error");
      return;
    }
    notify("Premios actualizados 🎁");
    setEditando(false);
    load();
  }

  if (loading || puntos.every((p) => p.puntos === 0)) return null;

  const premiosArr = [premios[1], premios[2], premios[3]];

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="flex items-center justify-between gap-2 border-b border-line p-[18px]">
        <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
          <Trophy size={15} strokeWidth={2} /> Ranking del mes
          <span className="font-normal text-ink-faint">— {monthLabel(mk)}</span>
        </h3>
        {isAdmin && (
          <button type="button" onClick={() => setEditando((v) => !v)} className="flex-none text-[12px] font-semibold text-accent">
            {editando ? "Cancelar" : "🎁 Premios"}
          </button>
        )}
      </div>

      {editando && (
        <form onSubmit={guardarPremios} className="flex flex-wrap items-end gap-2.5 border-b border-line p-[18px]">
          {[1, 2, 3].map((puesto) => (
            <div key={puesto} className="flex min-w-[140px] flex-1 flex-col gap-1.5">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                {puesto === 1 ? "🥇 1er puesto" : puesto === 2 ? "🥈 2do puesto" : "🥉 3er puesto"}
              </label>
              <input
                className="input"
                placeholder="Ej: Cena de equipo"
                value={form[puesto] ?? ""}
                onChange={(e) => setForm({ ...form, [puesto]: e.target.value })}
              />
            </div>
          ))}
          <button type="submit" disabled={guardando} className="btn-primary">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </form>
      )}

      <Podio
        items={puntos.map((r) => ({ ...r, nivelPuntos: nivelPuntos[r.member_id] ?? r.puntos }))}
        premios={premiosArr}
      />
      <div className="flex flex-col">
        {puntos
          .slice(3)
          .filter((r) => r.puntos > 0)
          .map((r, idx) => {
            const i = idx + 3;
            const nivelReal = nivelForPuntos(nivelPuntos[r.member_id] ?? r.puntos).actual;
            const est = nivelEstilo(nivelReal);
            return (
              <div
                key={r.member_id}
                className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                style={
                  est
                    ? { background: `color-mix(in srgb, ${est.color} 7%, transparent)`, boxShadow: `inset 3px 0 0 ${est.color}` }
                    : undefined
                }
              >
                <span className="w-6 flex-none text-center text-[15px]">{i + 1}</span>
                <ProfileLink id={r.member_id} className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar nombre={r.nombre} url={r.avatar_url} size={24} />
                  <span className="truncate text-[13px] font-semibold">{r.nombre}</span>
                  <span className="flex-none" title={nivelReal.nombre}>
                    <NivelEmblem nombre={nivelReal.nombre} size={18} />
                  </span>
                </ProfileLink>
                <span className="num flex-none text-[13px] font-bold" style={{ color: "var(--gold)" }}>
                  ⭐ {r.puntos.toLocaleString("es-AR")}
                </span>
              </div>
            );
          })}
      </div>
      <p className="border-t border-line px-[18px] py-2.5 text-[11px] leading-relaxed text-ink-faint">
        Arranca de cero cada mes · +15 cliente nuevo · +10 calificar un cliente · +2 por día activo (más con racha) ·
        +5 combinar cargas el mismo día · +3 por invitado · +3 por tarea del plan de hoy · +1 por aporte a una meta
        puntual · +50 por cumplir una meta personal.
      </p>
    </div>
  );
}
