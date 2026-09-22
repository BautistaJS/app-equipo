"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { DesafioSemanaRow } from "@/lib/database.types";
import { lunesDeLaSemana, sumarDias } from "@/lib/actividades";
import { EVENTO_DESAFIO } from "@/components/desafio-semanal";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import EmptyState from "@/components/empty-state";

const MEDALLAS = ["🥇", "🥈", "🥉"];

function rangoLabel(lunes: string) {
  const f = (iso: string) =>
    new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long" });
  return `${f(lunes)} al ${f(sumarDias(lunes, 6))}`;
}

/** Rankings de la semana (lunes a domingo) y premios por conducta — para que todos puedan ganar algo. */
export default function DesafioRankings() {
  const supabase = createClient();
  const lunes = useMemo(() => lunesDeLaSemana(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [filas, setFilas] = useState<DesafioSemanaRow[]>([]);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const { data } = await supabase.rpc("desafio_semana", { p_semana: lunes });
    setFilas(data ?? []);
  }

  useEffect(() => {
    load();
    window.addEventListener(EVENTO_DESAFIO, load);
    return () => window.removeEventListener(EVENTO_DESAFIO, load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const mio = filas.find((r) => r.member_id === userId);

  const categorias = [...rankings, ...premios];
  const lider = useMemo(() => {
    const conteo = new Map<string, { member_id: string; nombre: string; avatar_url: string | null; wins: number }>();
    for (const cat of categorias) {
      const ganador = top(cat.valor, 1)[0];
      if (!ganador) continue;
      const cur =
        conteo.get(ganador.member_id) ?? { member_id: ganador.member_id, nombre: ganador.nombre, avatar_url: ganador.avatar_url, wins: 0 };
      cur.wins += 1;
      conteo.set(ganador.member_id, cur);
    }
    const ordenado = Array.from(conteo.values()).sort((a, b) => b.wins - a.wins);
    if (ordenado.length === 0) return null;
    const [primero, segundo] = ordenado;
    if (primero.wins < 2 || primero.wins === segundo?.wins) return null;
    return { ...primero, total: categorias.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas]);

  const [tab, setTab] = useState(0);
  const rankingActivo = rankings[tab];
  const listaActiva = top(rankingActivo.valor);

  return (
    <section className="mb-5">
      <div className="mb-3">
        <h3 className="font-display text-[18px] font-semibold">Rankings de la semana</h3>
        <div className="mt-0.5 text-[13px] text-ink-soft">
          Semana del {rangoLabel(lunes)} · arrancan de cero cada lunes
        </div>
      </div>

      {lider && (
        <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-gold/30 bg-gold-soft px-4 py-3">
          <span className="text-[18px]">👑</span>
          <ProfileLink id={lider.member_id} className="flex min-w-0 flex-1 items-center gap-2">
            <span className="text-[13px] font-semibold" style={{ color: "var(--gold)" }}>
              {lider.nombre} lidera {lider.wins} de {lider.total} categorías esta semana
            </span>
          </ProfileLink>
        </div>
      )}

      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex items-center gap-1 border-b border-line p-2">
          {rankings.map((rk, i) => (
            <button
              key={rk.titulo}
              type="button"
              onClick={() => setTab(i)}
              aria-pressed={tab === i}
              className={`flex-1 rounded-lg px-2.5 py-2 text-[13px] font-semibold transition-colors ${
                tab === i ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-surface-2"
              }`}
            >
              {rk.medalla} {rk.titulo.replace("Ranking de ", "")}
            </button>
          ))}
        </div>
        {listaActiva.length === 0 ? (
          <EmptyState variant="chart" title="Todavía nadie esta semana" />
        ) : (
          listaActiva.map((r, i) => (
            <div key={r.member_id} className="flex items-center gap-2.5 border-t border-line px-4 py-2.5 first:border-t-0">
              <span className="w-5 flex-none text-center text-[13px]">{MEDALLAS[i] ?? i + 1}</span>
              <ProfileLink id={r.member_id} className="flex min-w-0 flex-1 items-center gap-2">
                <Avatar nombre={r.nombre} url={r.avatar_url} size={22} />
                <span className="truncate text-[13px] font-semibold">{r.nombre}</span>
              </ProfileLink>
              <span className="num flex-none text-[13px] text-ink-soft">
                {rankingActivo.valor(r)} {rankingActivo.unidad}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="mb-2">
        <h4 className="text-[15px] font-semibold">Premios por conducta</h4>
        <p className="mt-0.5 text-[13px] text-ink-soft">
          No todo es quién vendió más — cualquiera puede ganar uno, aunque recién esté arrancando.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {premios.map((p) => {
          const ganador = top(p.valor, 1)[0];
          return (
            <div key={p.titulo} className="rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow)]">
              <div className="mb-2 text-[15px] font-semibold">
                {p.emoji} {p.titulo}
              </div>
              {ganador ? (
                <ProfileLink id={ganador.member_id} className="flex items-center gap-2">
                  <Avatar nombre={ganador.nombre} url={ganador.avatar_url} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold">{ganador.nombre}</span>
                    <span className="num block text-[12px] text-ink-soft">
                      {p.valor(ganador)} {p.unidad}
                    </span>
                  </span>
                </ProfileLink>
              ) : (
                <p className="text-[13px] text-ink-faint">Todavía sin ganador — puede ser vos.</p>
              )}
              {mio && (
                <div className="mt-2.5 border-t border-line pt-2 text-[12px] text-ink-faint">
                  Vos: {Math.max(0, p.valor(mio))} {p.unidad}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
