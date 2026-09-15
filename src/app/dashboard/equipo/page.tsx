"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile, TeamClienteRow, TeamCommissionRow } from "@/lib/database.types";
import { currentMonthKey, fmtDate, fmtMoney, monthLabel } from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";

function initials(nombre: string) {
  return nombre.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export default function EquipoPage() {
  const supabase = createClient();
  const [me, setMe] = useState<Profile | null>(null);
  const [rows, setRows] = useState<TeamCommissionRow[]>([]);
  const [niveles, setNiveles] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [misPropios, setMisPropios] = useState({ qualified: 0, commission: 0, pendientes: 0 });

  const [teamClientes, setTeamClientes] = useState<TeamClienteRow[]>([]);
  const [clientesLoading, setClientesLoading] = useState(true);
  const [estadoFiltro, setEstadoFiltro] = useState<"todos" | "nuevo" | "calificado">("todos");
  const [busqueda, setBusqueda] = useState("");

  const [broadcastTitulo, setBroadcastTitulo] = useState("");
  const [broadcastCuerpo, setBroadcastCuerpo] = useState("");
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastOk, setBroadcastOk] = useState(false);

  const mk = currentMonthKey();

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: profile }, { data: team }, { data: settings }, { data: misClientes }, { count: misPendientes }] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.rpc("team_commission_summary", { target_month: mk }),
        supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
        supabase
          .from("clientes")
          .select("comision")
          .eq("owner_id", user.id)
          .eq("calificado", true)
          .eq("mes_calificacion", mk),
        supabase
          .from("clientes")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", user.id)
          .eq("calificado", false),
      ]);

    setMe(profile ?? null);
    setRows(team ?? []);
    setNiveles((settings?.comision_indirecta as Record<string, number>) ?? {});
    setMisPropios({
      qualified: misClientes?.length ?? 0,
      commission: (misClientes ?? []).reduce((s, c) => s + Number(c.comision || 0), 0),
      pendientes: misPendientes ?? 0,
    });
    setLoading(false);
  }

  async function loadTeamClientes() {
    const { data } = await supabase.rpc("team_clientes");
    setTeamClientes(data ?? []);
    setClientesLoading(false);
  }

  useEffect(() => {
    load();
    loadTeamClientes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const teamClientesFiltrados = useMemo(() => {
    let rows = teamClientes.slice();
    if (estadoFiltro === "nuevo") rows = rows.filter((c) => !c.calificado);
    else if (estadoFiltro === "calificado") rows = rows.filter((c) => c.calificado);
    if (busqueda.trim()) {
      const q = busqueda.trim().toLowerCase();
      rows = rows.filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          String(c.cuenta || "").toLowerCase().includes(q) ||
          c.owner_nombre.toLowerCase().includes(q),
      );
    }
    return rows;
  }, [teamClientes, estadoFiltro, busqueda]);

  async function saveNiveles(next: Record<string, number>) {
    setNiveles(next);
    await supabase.from("settings").update({ comision_indirecta: next }).eq("id", 1);
  }

  function addNivel() {
    const keys = Object.keys(niveles).map(Number);
    const nextKey = keys.length ? Math.max(...keys) + 1 : 1;
    saveNiveles({ ...niveles, [String(nextKey)]: 10 });
  }

  function updateNivel(key: string, value: number) {
    saveNiveles({ ...niveles, [key]: value });
  }

  function removeNivel(key: string) {
    const next = { ...niveles };
    delete next[key];
    saveNiveles(next);
  }

  async function sendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!broadcastTitulo.trim() || !broadcastCuerpo.trim()) return;
    setBroadcastSending(true);
    setBroadcastOk(false);
    // La ruta hace las dos cosas: escribe la notificación en la app (vía
    // send_broadcast) y además manda el push real a todo el equipo —
    // necesita la clave privada de VAPID, que solo existe en el servidor.
    const res = await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "broadcast", titulo: broadcastTitulo.trim(), cuerpo: broadcastCuerpo.trim() }),
    });
    setBroadcastSending(false);
    if (res.ok) {
      setBroadcastTitulo("");
      setBroadcastCuerpo("");
      setBroadcastOk(true);
      setTimeout(() => setBroadcastOk(false), 3000);
    }
  }

  const isAdmin = me?.referred_by === null;
  const totalIndirecto = rows.reduce((s, r) => s + Number(r.monto || 0), 0);
  const nivelKeys = Object.keys(niveles).map(Number).sort((a, b) => a - b);

  const depthsPresent = Array.from(new Set(rows.map((r) => r.depth))).sort((a, b) => a - b);
  const porNivel = depthsPresent.map((depth) => {
    const miembrosNivel = rows.filter((r) => r.depth === depth);
    return {
      depth,
      personas: miembrosNivel.length,
      calificados: miembrosNivel.reduce((s, r) => s + r.qualified_count, 0),
      pendientes: miembrosNivel.reduce((s, r) => s + r.clientes_pendientes, 0),
      rate: niveles[String(depth)] ?? 0,
    };
  });

  return (
    <section className="animate-in">
      <div className="mb-6">
        <h2 className="font-display text-[26px] font-semibold">Equipo</h2>
        <div className="mt-1 text-[13px] text-ink-soft">Tu red de referidos y la comisión indirecta que generan</div>
      </div>

      {loading ? (
        <p className="text-sm text-ink-faint">Cargando…</p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3">
            <KpiTile
              label="Comisión indirecta (mes)"
              value={"US$" + fmtMoney(totalIndirecto)}
              delta={`De tu red en ${monthLabel(mk)}`}
            />
            <KpiTile label="Personas en tu red" value={rows.length} />
            <KpiTile
              label="Calificados de tu red (mes)"
              value={rows.reduce((s, r) => s + r.qualified_count, 0)}
            />
          </div>

          <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
            <div className="border-b border-line p-[18px]">
              <h3 className="text-[15px] font-semibold">Indirectos por nivel</h3>
              <div className="mt-0.5 text-[12px] text-ink-soft">
                Personas en cada nivel, y sus clientes calificados vs. pendientes — un miembro del
                equipo cuenta desde que se une, calificado/pendiente es de sus clientes
              </div>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 p-[18px]">
              {porNivel.length === 0 ? (
                <p className="text-[13px] text-ink-faint">Todavía no tenés indirectos.</p>
              ) : (
                porNivel.map((n) => (
                  <div key={n.depth} className="rounded-lg border border-line p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">
                        Nivel {n.depth}
                      </span>
                      <span className="text-[11px] font-semibold text-ink-faint">US${n.rate}/calif.</span>
                    </div>
                    <div className="font-display text-2xl font-semibold">
                      {n.personas} <span className="text-sm font-normal text-ink-faint">persona{n.personas === 1 ? "" : "s"}</span>
                    </div>
                    <div className="mt-1.5 flex gap-3 text-[12px]">
                      <span className="text-success">{n.calificados} clientes calif.</span>
                      <span className="text-warn">{n.pendientes} pendientes</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Tu red</h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">
                  Quién invitaste vos, y a quién invitaron ellos
                </div>
              </div>
              <div className="flex flex-col gap-1.5 p-[18px]">
                {rows.length === 0 ? (
                  <p className="text-[13px] text-ink-faint">
                    Todavía nadie se registró con tu nombre como invitador. Compartí este mismo link para
                    sumar gente a tu equipo.
                  </p>
                ) : (
                  rows.map((r) => (
                    <div
                      key={r.member_id}
                      className="flex items-center gap-2.5 rounded-lg border border-line bg-surface p-2.5 px-3.5"
                    >
                      <span className="flex h-[26px] w-[26px] flex-none items-center justify-center rounded-full bg-accent-soft font-display text-xs font-bold text-accent">
                        {initials(r.nombre)}
                      </span>
                      <div>
                        <div className="text-[13.5px] font-semibold">{r.nombre}</div>
                        <div className="text-[10.5px] font-semibold text-ink-faint">
                          Nivel {r.depth} · US${r.rate}/calificado
                        </div>
                      </div>
                      <div className="ml-auto text-right text-[12px] text-ink-soft">
                        <span className="num font-semibold text-ink">{r.qualified_count}</span> calif. ·{" "}
                        <span className="num font-semibold text-warn">{r.clientes_pendientes}</span> pend. ·{" "}
                        <span className="num font-semibold text-ink">US${fmtMoney(r.monto)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Comisión por nivel</h3>
              </div>
              <div className="p-[18px]">
                <p className="mb-3.5 text-[13px] text-ink-soft">
                  Lo que cada uno cobra por sus propios clientes calificados es aparte (se ve en
                  Clientes). Acá se configura cuánto se cobra por nivel de equipo: Nivel 1 son los
                  clientes de la gente que invitaste directo, Nivel 2 los de quienes invitó tu gente,
                  y así.
                  {!isAdmin && " Solo el líder del equipo puede editar estos valores."}
                </p>
                {isAdmin ? (
                  <>
                    <div className="mb-3 flex flex-col gap-2.5">
                      {nivelKeys.map((k) => (
                        <div key={k} className="flex items-end gap-2.5">
                          <div className="w-[110px] flex-none">
                            <div className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">
                              Nivel {k}
                            </div>
                            <div className="mt-1.5 text-[11.5px] text-ink-faint">
                              a {k} salto{k > 1 ? "s" : ""}
                            </div>
                          </div>
                          <div className="flex-1">
                            <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">
                              Monto por calificado (USD)
                            </label>
                            <input
                              type="number"
                              value={niveles[String(k)]}
                              onChange={(e) => updateNivel(String(k), Number(e.target.value))}
                              className="input mt-1.5"
                            />
                          </div>
                          <button
                            onClick={() => removeNivel(String(k))}
                            className="icon-btn text-danger mb-0.5"
                            title="Quitar nivel"
                          >
                            🗑
                          </button>
                        </div>
                      ))}
                    </div>
                    <button onClick={addNivel} className="btn-ghost">
                      + Agregar nivel
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    {nivelKeys.map((k) => (
                      <div
                        key={k}
                        className="flex items-center justify-between rounded-lg border border-line px-3 py-2"
                      >
                        <span className="text-[13px] font-semibold">Nivel {k}</span>
                        <span className="num text-[13px] text-ink-soft">US${niveles[String(k)]}/calificado</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="mt-4 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Enviar mensaje al equipo</h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">
                  Le llega como notificación a todos, incluida tu cuenta.
                </div>
              </div>
              <form onSubmit={sendBroadcast} className="flex flex-col gap-2.5 p-[18px]">
                <input
                  value={broadcastTitulo}
                  onChange={(e) => setBroadcastTitulo(e.target.value)}
                  placeholder="Título — ej: Cambio en la comisión de nivel 1"
                  required
                  className="input"
                />
                <textarea
                  value={broadcastCuerpo}
                  onChange={(e) => setBroadcastCuerpo(e.target.value)}
                  placeholder="Mensaje…"
                  required
                  rows={3}
                  className="input resize-none"
                />
                <div className="flex items-center justify-end gap-3">
                  {broadcastOk && <span className="text-[12px] font-semibold text-success">Enviado ✓</span>}
                  <button type="submit" className="btn-primary" disabled={broadcastSending}>
                    {broadcastSending ? "Enviando…" : "Enviar a todo el equipo"}
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="mt-4 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
            <div className="border-b border-line p-[18px]">
              <h3 className="text-[15px] font-semibold">Miembros del equipo</h3>
              <div className="mt-0.5 text-[12px] text-ink-soft">
                Para sumar a alguien: que abra este mismo link y se registre eligiendo tu nombre como quien lo
                invitó
              </div>
            </div>
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <th className="px-3.5 py-2.5 text-left font-semibold">Nombre</th>
                    <th className="px-3.5 py-2.5 text-left font-semibold">Invitado por</th>
                    <th className="px-3.5 py-2.5 text-left font-semibold">Calificados (mes)</th>
                    <th className="px-3.5 py-2.5 text-left font-semibold">Pendientes</th>
                    <th className="px-3.5 py-2.5 text-left font-semibold">Comisión propia (mes)</th>
                  </tr>
                </thead>
                <tbody>
                  {me && (
                    <tr className="border-t border-line">
                      <td className="px-3.5 py-2.5 font-semibold">{me.nombre} (vos)</td>
                      <td className="px-3.5 py-2.5 text-ink-faint">—</td>
                      <td className="num px-3.5 py-2.5">{misPropios.qualified}</td>
                      <td className="num px-3.5 py-2.5 text-warn">{misPropios.pendientes}</td>
                      <td className="num px-3.5 py-2.5">US${fmtMoney(misPropios.commission)}</td>
                    </tr>
                  )}
                  {rows.map((r) => (
                    <tr key={r.member_id} className="border-t border-line">
                      <td className="px-3.5 py-2.5 font-semibold">{r.nombre}</td>
                      <td className="px-3.5 py-2.5 text-ink-faint">
                        {r.referred_by === me?.id ? me?.nombre : "—"}
                      </td>
                      <td className="num px-3.5 py-2.5">{r.qualified_count}</td>
                      <td className="num px-3.5 py-2.5 text-warn">{r.clientes_pendientes}</td>
                      <td className="num px-3.5 py-2.5">US${fmtMoney(r.own_commission_sum)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
            <div className="border-b border-line p-[18px]">
              <h3 className="text-[15px] font-semibold">Clientes del equipo — vista jerárquica</h3>
              <div className="mt-0.5 text-[12px] text-ink-soft">
                Vos y tu red hacia abajo. Quien te invitó, o cualquiera fuera de tu red, no ve esto.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 p-[18px] pb-3">
              <div className="flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
                {(["todos", "nuevo", "calificado"] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setEstadoFiltro(v)}
                    className={`rounded-md px-3 py-1.5 text-[12.5px] font-semibold ${
                      estadoFiltro === v ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
                    }`}
                  >
                    {v === "todos" ? "Todos" : v === "nuevo" ? "Sin calificar" : "Calificados"}
                  </button>
                ))}
              </div>
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar cliente, cuenta o integrante…"
                className="input min-w-[200px] flex-1"
              />
            </div>

            {clientesLoading ? (
              <p className="p-6 text-center text-[13px] text-ink-faint">Cargando…</p>
            ) : teamClientesFiltrados.length === 0 ? (
              <p className="border-t border-line p-6 text-center text-[13px] text-ink-faint">
                {teamClientes.length === 0
                  ? "Todavía nadie de tu red cargó clientes."
                  : "Sin clientes con estos filtros."}
              </p>
            ) : (
              <>
                <div className="hidden overflow-x-auto border-t border-line sm:block">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Nivel</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Integrante</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Cliente</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Teléfono</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Fecha</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Fondeo</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Cuenta</th>
                        <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teamClientesFiltrados.map((c) => (
                        <tr key={c.cliente_id} className="border-t border-line hover:bg-surface-2">
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-ink-faint">
                            {c.depth === 0 ? "Vos" : `Nivel ${c.depth}`}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold">{c.owner_nombre}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5">{c.nombre}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-ink-faint">{c.telefono || "—"}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5">{fmtDate(c.fecha)}</td>
                          <td className="num whitespace-nowrap px-3.5 py-2.5">{c.fondeo ? "$" + c.fondeo : "—"}</td>
                          <td className="num whitespace-nowrap px-3.5 py-2.5">{c.cuenta || "—"}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5">
                            {c.calificado ? (
                              <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                                Calificado
                              </span>
                            ) : (
                              <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                                Nuevo
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col gap-2 border-t border-line p-[18px] sm:hidden">
                  {teamClientesFiltrados.map((c) => (
                    <div key={c.cliente_id} className="rounded-lg border border-line p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{c.nombre}</span>
                        {c.calificado ? (
                          <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                            Calificado
                          </span>
                        ) : (
                          <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                            Nuevo
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[12px] text-ink-soft">
                        {c.owner_nombre} · {c.depth === 0 ? "Vos" : `Nivel ${c.depth}`}
                      </div>
                      <div className="mt-1 text-[12px] text-ink-faint">
                        {c.telefono || "Sin teléfono"} · {fmtDate(c.fecha)}
                      </div>
                      <div className="mt-1 text-[12px] text-ink-faint">
                        Fondeo {c.fondeo ? "$" + c.fondeo : "—"} · Cuenta {c.cuenta || "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
