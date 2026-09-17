"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Encuesta, EncuestaResultadoRow } from "@/lib/database.types";

/** Encuestas rápidas del admin, con resultados en vivo — cualquiera vota y puede cambiar el voto. */
export default function TeamPolls({ meId, isAdmin }: { meId: string; isAdmin: boolean }) {
  const supabase = createClient();
  const [encuestas, setEncuestas] = useState<Encuesta[]>([]);
  const [misVotos, setMisVotos] = useState<Record<string, number>>({});
  const [resultados, setResultados] = useState<Record<string, EncuestaResultadoRow[]>>({});
  const [loading, setLoading] = useState(true);
  const [votando, setVotando] = useState<string | null>(null);
  const [cerrando, setCerrando] = useState<string | null>(null);

  async function load() {
    const [{ data: ev }, { data: votos }] = await Promise.all([
      supabase.from("encuestas").select("*").order("created_at", { ascending: false }).limit(15),
      supabase.from("encuesta_votos").select("*").eq("owner_id", meId),
    ]);
    setEncuestas(ev ?? []);
    setMisVotos(Object.fromEntries((votos ?? []).map((v) => [v.encuesta_id, v.opcion])));

    const results: Record<string, EncuestaResultadoRow[]> = {};
    await Promise.all(
      (ev ?? []).map(async (e) => {
        const { data } = await supabase.rpc("encuesta_resultados", { target_id: e.id });
        results[e.id] = data ?? [];
      }),
    );
    setResultados(results);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function votar(encuestaId: string, opcion: number) {
    setVotando(encuestaId);
    await supabase.from("encuesta_votos").upsert({ encuesta_id: encuestaId, owner_id: meId, opcion });
    await load();
    setVotando(null);
  }

  async function cerrar(encuestaId: string) {
    setCerrando(encuestaId);
    await supabase.from("encuestas").update({ cerrada: true }).eq("id", encuestaId);
    await load();
    setCerrando(null);
  }

  if (loading || encuestas.length === 0) return null;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="border-b border-line p-[18px]">
        <h3 className="text-[15px] font-semibold">📊 Encuestas</h3>
        <div className="mt-0.5 text-[12px] text-ink-soft">Votá y mirá los resultados en vivo</div>
      </div>
      <div className="flex flex-col">
        {encuestas.map((e) => {
          const res = resultados[e.id] ?? [];
          const total = res.reduce((s, r) => s + r.votos, 0);
          const miVoto = misVotos[e.id];
          return (
            <div key={e.id} className="border-t border-line p-[18px] first:border-t-0">
              <div className="mb-2.5 flex items-start justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-semibold">{e.pregunta}</p>
                  <p className="text-[11px] text-ink-faint">
                    {e.created_by_nombre} · {total} voto{total === 1 ? "" : "s"}
                    {e.cerrada ? " · cerrada" : ""}
                  </p>
                </div>
                {isAdmin && !e.cerrada && (
                  <button
                    onClick={() => cerrar(e.id)}
                    disabled={cerrando === e.id}
                    className="btn-ghost flex-none text-[11px]"
                  >
                    {cerrando === e.id ? "…" : "Cerrar"}
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {e.opciones.map((opt, i) => {
                  const votosOpt = res.find((r) => r.opcion === i)?.votos ?? 0;
                  const pct = total > 0 ? Math.round((votosOpt / total) * 100) : 0;
                  const esMiVoto = miVoto === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => votar(e.id, i)}
                      disabled={e.cerrada || votando === e.id}
                      className="relative overflow-hidden rounded-lg border border-line px-3 py-2 text-left text-[12.5px] disabled:cursor-default"
                    >
                      <span
                        className="absolute inset-y-0 left-0 transition-[width]"
                        style={{ width: `${pct}%`, background: esMiVoto ? "var(--accent-soft)" : "var(--surface-2)" }}
                      />
                      <span className="relative flex items-center justify-between gap-2">
                        <span className={esMiVoto ? "font-semibold text-accent" : ""}>
                          {esMiVoto ? "✓ " : ""}
                          {opt}
                        </span>
                        <span className="num flex-none text-ink-soft">
                          {pct}% ({votosOpt})
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
