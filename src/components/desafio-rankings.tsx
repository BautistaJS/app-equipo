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

  return (
    <section className="mb-5">
      <div className="mb-3">
        <h3 className="font-display text-[18px] font-semibold">Rankings de la semana</h3>
        <div className="mt-0.5 text-[12.5px] text-ink-soft">
          Semana del {rangoLabel(lunes)} · arrancan de cero cada lunes
        </div>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {rankings.map((rk) => {
          const lista = top(rk.valor);
          return (
            <div key={rk.titulo} className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[16px]">
                <h4 className="text-[14px] font-semibold">
                  {rk.medalla} {rk.titulo}
                </h4>
              </div>
              {lista.length === 0 ? (
                <EmptyState variant="chart" title="Todavía nadie esta semana" />
              ) : (
                lista.map((r, i) => (
                  <div key={r.member_id} className="flex items-center gap-2.5 border-t border-line px-4 py-2.5 first:border-t-0">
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
        <h4 className="text-[15px] font-semibold">Premios por conducta</h4>
        <p className="mt-0.5 text-[12.5px] text-ink-soft">
          No todo es quién vendió más — cualquiera puede ganar uno, aunque recién esté arrancando.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {premios.map((p) => {
          const ganador = top(p.valor, 1)[0];
          return (
            <div key={p.titulo} className="rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow)]">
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
    </section>
  );
}
