"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PremioPodio, TeamPuntosRow } from "@/lib/database.types";
import { nivelEquipoForPuntos, nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import ProgressBar from "@/components/progress-bar";
import Podio from "@/components/podio";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import NivelEmblem from "@/components/nivel-emblem";
import { useToast } from "@/components/toast-provider";
import { Trophy } from "lucide-react";

/**
 * Ranking general del equipo: no es el semanal por categoría (ese arranca de cero
 * cada lunes) — este suma TODO lo que ya da puntos (calificados, constancia,
 * combos, invitados, insignias) de forma acumulada. El top 3 puede tener premio,
 * definido por un admin.
 */
export default function RankingGeneral({ isAdmin }: { isAdmin: boolean }) {
  const supabase = createClient();
  const notify = useToast();
  const [puntos, setPuntos] = useState<TeamPuntosRow[]>([]);
  const [premios, setPremios] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<Record<number, string>>({ 1: "", 2: "", 3: "" });
  const [guardando, setGuardando] = useState(false);

  async function load() {
    const [{ data: puntosData }, { data: premiosData }] = await Promise.all([
      supabase.rpc("team_puntos"),
      supabase.from("premios_podio").select("*"),
    ]);
    setPuntos(puntosData ?? []);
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
    const filas: PremioPodio[] = [1, 2, 3].map((puesto) => ({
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

  if (loading || puntos.length === 0) return null;

  const totalEquipo = puntos.reduce((s, r) => s + r.puntos, 0);
  const { actual, siguiente } = nivelEquipoForPuntos(totalEquipo);
  const pct = siguiente
    ? Math.min(100, Math.round(((totalEquipo - actual.min) / (siguiente.min - actual.min)) * 100))
    : 100;
  const premiosArr = [premios[1], premios[2], premios[3]];

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="border-b border-line p-[18px]">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[22px]">{actual.icon}</span>
            <div>
              <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                <Trophy size={15} strokeWidth={2} /> Ranking general — Nivel del equipo: {actual.nombre}
              </h3>
              <div className="text-[12px] text-ink-faint">
                Suma de los puntos de todos, acumulado — {totalEquipo.toLocaleString("es-AR")} en total
              </div>
            </div>
          </div>
          {isAdmin && (
            <button type="button" onClick={() => setEditando((v) => !v)} className="flex-none text-[12px] font-semibold text-accent">
              {editando ? "Cancelar" : "🎁 Premios"}
            </button>
          )}
        </div>
        <ProgressBar pct={pct} />
        {siguiente && (
          <div className="mt-1.5 text-right text-[11px] text-ink-faint">
            {totalEquipo.toLocaleString("es-AR")}/{siguiente.min.toLocaleString("es-AR")} para {siguiente.icon} {siguiente.nombre}
          </div>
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

      <Podio items={puntos} premios={premiosArr} />
      <div className="flex flex-col">
        {puntos.slice(3).map((r, idx) => {
          const i = idx + 3;
          const est = nivelEstilo(nivelForPuntos(r.puntos).actual);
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
                <span className="flex-none" title={nivelForPuntos(r.puntos).actual.nombre}>
                  <NivelEmblem nombre={nivelForPuntos(r.puntos).actual.nombre} size={18} />
                </span>
              </ProfileLink>
              <span className="num flex-none text-[13px] font-bold" style={{ color: "var(--gold)" }}>
                ⭐ {r.puntos.toLocaleString("es-AR")}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
