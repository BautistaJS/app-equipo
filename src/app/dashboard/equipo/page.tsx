"use client";

import { useRefreshEvent } from "@/lib/use-refresh-event";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  MetaEquipo,
  Profile,
  TeamActivityRow,
  TeamClienteRow,
  TeamCommissionRow,
  TeamInvitadosRow,
  TeamMetaPersonalRow,
  TeamMonthReportRow,
  TeamPuntosRow,
} from "@/lib/database.types";
import {
  computeStreak,
  currentMonthKey,
  daysSince,
  daysToQualifyMonth,
  fmtDate,
  fmtMoney,
  lastSeenLabel,
  monthKey,
  monthLabel,
} from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";
import LoadingSpinner from "@/components/loading-spinner";
import { PageSkeleton } from "@/components/skeleton";
import TeamTree from "@/components/team-tree";
import TeamFeed from "@/components/team-feed";
import EmptyState from "@/components/empty-state";
import TeamPolls from "@/components/team-polls";
import ProfileLink from "@/components/profile-link";
import Avatar from "@/components/avatar";
import { useOnlinePresence } from "@/components/online-presence";
import SectionIntro from "@/components/section-intro";
import { useToast } from "@/components/toast-provider";
import { exportTeamMonthPdf } from "./export-team-pdf";
import { Target, BarChart3, TrendingUp, Users, UsersRound } from "lucide-react";
import SectionCover from "@/components/section-cover";
import MetasPuntuales from "@/components/metas-puntuales";
import { loadCache, saveCache } from "@/lib/local-cache";
import ProgressBar from "@/components/progress-bar";
import { BADGE_ICONS } from "@/components/badges";
import Podio from "@/components/podio";
import NivelEmblem from "@/components/nivel-emblem";
import { nivelEquipoForPuntos, nivelEstilo, nivelForPuntos } from "@/lib/niveles";

export default function EquipoPage() {
  const supabase = createClient();
  const [me, setMe] = useState<Profile | null>(null);
  const [rows, setRows] = useState<TeamCommissionRow[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [todos, setTodos] = useState<Pick<Profile, "id" | "nombre" | "avatar_url" | "last_seen" | "badges_unlocked">[]>([]);
  const [niveles, setNiveles] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [misPropios, setMisPropios] = useState({ qualified: 0, commission: 0, pendientes: 0 });

  const [teamClientes, setTeamClientes] = useState<TeamClienteRow[]>(
    () => loadCache<TeamClienteRow[]>("equipo_clientes_v1") ?? [],
  );
  const [clientesLoading, setClientesLoading] = useState(() => !loadCache<TeamClienteRow[]>("equipo_clientes_v1"));
  const [estadoFiltro, setEstadoFiltro] = useState<"todos" | "nuevo" | "calificado">("todos");
  const [busqueda, setBusqueda] = useState("");
  const [visibleCount, setVisibleCount] = useState(25);
  const [activity, setActivity] = useState<TeamActivityRow[]>([]);
  const [metasEquipo, setMetasEquipo] = useState<MetaEquipo[]>([]);
  const [monthReport, setMonthReport] = useState<TeamMonthReportRow[]>([]);
  const [invitadosSummary, setInvitadosSummary] = useState<TeamInvitadosRow[]>([]);
  const [puntosEquipo, setPuntosEquipo] = useState<TeamPuntosRow[]>([]);
  const [metasPersonales, setMetasPersonales] = useState<TeamMetaPersonalRow[]>([]);
  const [metaForm, setMetaForm] = useState({
    tipo: "clientes_nuevos" as MetaEquipo["tipo"],
    objetivo: "",
  });
  const [guardandoMeta, setGuardandoMeta] = useState(false);
  const [generandoReporte, setGenerandoReporte] = useState(false);
  const [misInvitados, setMisInvitados] = useState("");
  const [guardandoInvitados, setGuardandoInvitados] = useState(false);
  const online = useOnlinePresence();
  const notify = useToast();

  const mk = currentMonthKey();

  type EquipoCache = {
    me: Profile | null;
    rows: TeamCommissionRow[];
    metasEquipo: MetaEquipo[];
    monthReport: TeamMonthReportRow[];
    invitadosSummary: TeamInvitadosRow[];
    puntosEquipo: TeamPuntosRow[];
    metasPersonales: TeamMetaPersonalRow[];
    todos: Pick<Profile, "id" | "nombre" | "avatar_url" | "last_seen" | "badges_unlocked">[];
    avatars: Record<string, string | null>;
    niveles: Record<string, number>;
    misPropios: { qualified: number; commission: number; pendientes: number };
  };

  function aplicarCache(c: EquipoCache) {
    setMe(c.me);
    setRows(c.rows);
    setMetasEquipo(c.metasEquipo);
    setMonthReport(c.monthReport);
    setInvitadosSummary(c.invitadosSummary);
    setPuntosEquipo(c.puntosEquipo);
    setMetasPersonales(c.metasPersonales);
    setTodos(c.todos);
    setAvatars(c.avatars);
    setNiveles(c.niveles);
    setMisPropios(c.misPropios);
    setLoading(false);
  }

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const cacheKey = `equipo_v1_${user.id}`;
    const cacheInicial = loadCache<EquipoCache>(cacheKey);
    if (cacheInicial) aplicarCache(cacheInicial);

    const [
      { data: profile },
      { data: team },
      { data: settings },
      { data: misClientes },
      { count: misPendientes },
      { data: avatarRows },
      { data: metasEquipoData },
      { data: monthReportData },
      { data: invitadosData },
      { data: puntosData },
      { data: metasPersonalesData },
    ] = await Promise.all([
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
      supabase.from("profiles").select("id, nombre, avatar_url, last_seen, badges_unlocked").order("nombre"),
      supabase.from("metas_equipo").select("*").eq("mes", mk),
      supabase.rpc("team_month_report", { target_month: mk }),
      supabase.rpc("team_invitados_summary", { target_month: mk }),
      supabase.rpc("team_puntos"),
      supabase.rpc("team_metas_personales", { target_month: mk }),
    ]);

    setMe(profile ?? null);
    setRows(team ?? []);
    setMetasEquipo(metasEquipoData ?? []);
    setMonthReport(monthReportData ?? []);
    setInvitadosSummary(invitadosData ?? []);
    setPuntosEquipo(puntosData ?? []);
    setMetasPersonales(metasPersonalesData ?? []);
    setTodos(avatarRows ?? []);
    setAvatars(Object.fromEntries((avatarRows ?? []).map((p) => [p.id, p.avatar_url])));
    setNiveles((settings?.comision_indirecta as Record<string, number>) ?? {});
    const misPropiosObj = {
      qualified: misClientes?.length ?? 0,
      commission: (misClientes ?? []).reduce((s, c) => s + Number(c.comision || 0), 0),
      pendientes: misPendientes ?? 0,
    };
    setMisPropios(misPropiosObj);
    setLoading(false);

    saveCache(cacheKey, {
      me: profile ?? null,
      rows: team ?? [],
      metasEquipo: metasEquipoData ?? [],
      monthReport: monthReportData ?? [],
      invitadosSummary: invitadosData ?? [],
      puntosEquipo: puntosData ?? [],
      metasPersonales: metasPersonalesData ?? [],
      todos: avatarRows ?? [],
      avatars: Object.fromEntries((avatarRows ?? []).map((p) => [p.id, p.avatar_url])),
      niveles: (settings?.comision_indirecta as Record<string, number>) ?? {},
      misPropios: misPropiosObj,
    } satisfies EquipoCache);
  }

  async function loadTeamClientes() {
    const { data } = await supabase.rpc("team_clientes");
    const rows = data ?? [];
    setTeamClientes(rows);
    setClientesLoading(false);
    saveCache("equipo_clientes_v1", rows);
  }

  useRefreshEvent(() => {
    load();
    loadTeamClientes();
  });

  async function loadActivity() {
    const { data } = await supabase.rpc("team_activity_summary");
    setActivity(data ?? []);
  }

  async function guardarMetaEquipo(e: React.FormEvent) {
    e.preventDefault();
    if (!me || !metaForm.objetivo) return;
    setGuardandoMeta(true);
    const { error } = await supabase
      .from("metas_equipo")
      .upsert(
        { mes: mk, tipo: metaForm.tipo, objetivo: Number(metaForm.objetivo), created_by: me.id },
        { onConflict: "mes,tipo" },
      );
    setGuardandoMeta(false);
    if (error) {
      notify("No pudimos guardar la meta. Probá de nuevo.", "error");
      return;
    }
    setMetaForm({ ...metaForm, objetivo: "" });
    notify("Meta del equipo actualizada");
    load();
  }

  async function quitarMetaEquipo(m: MetaEquipo) {
    if (!confirm(`¿Quitar la meta "${METAS_LABEL[m.tipo]}" de ${monthLabel(mk)}?`)) return;
    const { error } = await supabase.from("metas_equipo").delete().eq("id", m.id);
    if (error) {
      notify("No pudimos quitar la meta. Probá de nuevo.", "error");
      return;
    }
    notify("Meta quitada");
    load();
  }

  function editarMetaEquipo(m: MetaEquipo) {
    setMetaForm({ tipo: m.tipo, objetivo: String(m.objetivo) });
    document.getElementById("meta-equipo-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function agregarMisInvitados(e: React.FormEvent) {
    e.preventDefault();
    if (!me || !misInvitados || Number(misInvitados) <= 0) return;
    setGuardandoInvitados(true);
    const { error } = await supabase
      .from("invitados_presentacion")
      .insert({ owner_id: me.id, mes: mk, cantidad: Number(misInvitados) });
    setGuardandoInvitados(false);
    if (error) {
      notify("No pudimos sumar tus invitados. Probá de nuevo.", "error");
      return;
    }
    setMisInvitados("");
    notify(`Sumaste ${misInvitados} invitados a la meta 🎉`);
    load();
  }

  const totalClientesNuevosMes = monthReport.reduce((s, r) => s + r.clientes_nuevos, 0);
  const totalComisionMes = monthReport.reduce((s, r) => s + r.comision, 0);
  const totalInvitadosMes = invitadosSummary.reduce((s, r) => s + r.cantidad, 0);

  const METAS_LABEL: Record<MetaEquipo["tipo"], string> = {
    clientes_nuevos: "Clientes nuevos",
    comision: "Comisión del equipo",
    invitados_presentacion: "Invitados a presentación",
  };

  const metasConProgreso = metasEquipo.map((m) => {
    const actual =
      m.tipo === "clientes_nuevos" ? totalClientesNuevosMes : m.tipo === "comision" ? totalComisionMes : totalInvitadosMes;
    return { ...m, actual, pct: Math.min(100, Math.round((actual / m.objetivo) * 100)) };
  });

  useEffect(() => {
    load();
    loadTeamClientes();
    loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leaderboardNuevos = useMemo(() => {
    const mkNow = currentMonthKey();
    const counts = new Map<string, { nombre: string; count: number }>();
    for (const c of teamClientes) {
      if (monthKey(c.fecha) !== mkNow) continue;
      const prev = counts.get(c.owner_id);
      counts.set(c.owner_id, { nombre: c.owner_nombre, count: (prev?.count ?? 0) + 1 });
    }
    return Array.from(counts.entries())
      .map(([owner_id, v]) => ({ owner_id, ...v }))
      .sort((a, b) => b.count - a.count);
  }, [teamClientes]);

  const mejorasSemana = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const diffDias = (fecha: string) =>
      Math.floor((now.getTime() - new Date(fecha + "T00:00:00").getTime()) / (24 * 60 * 60 * 1000));

    const porOwner = new Map<string, { nombre: string; estaSemana: number; previas: number }>();
    for (const c of teamClientes) {
      if (!c.fecha) continue;
      const dias = diffDias(c.fecha);
      if (dias < 0 || dias >= 35) continue;
      const prev = porOwner.get(c.owner_id) ?? { nombre: c.owner_nombre, estaSemana: 0, previas: 0 };
      if (dias < 7) prev.estaSemana++;
      else prev.previas++;
      porOwner.set(c.owner_id, prev);
    }
    return Array.from(porOwner.entries())
      .map(([owner_id, v]) => ({
        owner_id,
        nombre: v.nombre,
        estaSemana: v.estaSemana,
        promedioPrevio: Math.round((v.previas / 4) * 10) / 10,
        crecimiento: Math.round((v.estaSemana - v.previas / 4) * 10) / 10,
      }))
      .filter((r) => r.estaSemana > 0 || r.promedioPrevio > 0)
      .sort((a, b) => b.crecimiento - a.crecimiento)
      .slice(0, 3);
  }, [teamClientes]);

  const rachas = useMemo(() => {
    const byMember = new Map<string, { nombre: string; dates: string[] }>();
    for (const a of activity) {
      if (!byMember.has(a.member_id)) byMember.set(a.member_id, { nombre: a.nombre, dates: [] });
      byMember.get(a.member_id)!.dates.push(a.activity_date);
    }
    return Array.from(byMember.entries())
      .map(([member_id, v]) => {
        const lastDate = v.dates.slice().sort().pop() ?? null;
        return {
          member_id,
          nombre: v.nombre,
          streak: computeStreak(v.dates),
          diasSinActividad: daysSince(lastDate),
        };
      })
      .sort((a, b) => b.streak - a.streak);
  }, [activity]);

  const embudo = useMemo(() => {
    const porPersona = new Map<string, { nombre: string; dias: number[] }>();
    for (const c of teamClientes) {
      if (!c.calificado) continue;
      const dias = daysToQualifyMonth(c.fecha, c.mes_calificacion);
      if (dias == null) continue;
      if (!porPersona.has(c.owner_id)) porPersona.set(c.owner_id, { nombre: c.owner_nombre, dias: [] });
      porPersona.get(c.owner_id)!.dias.push(dias);
    }
    const personas = Array.from(porPersona.entries())
      .map(([owner_id, v]) => ({
        owner_id,
        nombre: v.nombre,
        promedio: Math.round(v.dias.reduce((s, d) => s + d, 0) / v.dias.length),
        cantidad: v.dias.length,
      }))
      .sort((a, b) => a.promedio - b.promedio);
    const promedioEquipo = personas.reduce((s, p) => s + p.promedio * p.cantidad, 0);
    const totalCalificados = personas.reduce((s, p) => s + p.cantidad, 0);
    return {
      personas,
      promedioEquipo: totalCalificados ? Math.round(promedioEquipo / totalCalificados) : null,
      totalCalificados,
    };
  }, [teamClientes]);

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

  useEffect(() => {
    setVisibleCount(25);
  }, [estadoFiltro, busqueda]);

  const teamClientesVisibles = teamClientesFiltrados.slice(0, visibleCount);

  const totalIndirecto = rows.reduce((s, r) => s + Number(r.monto || 0), 0);
  const nivelKeys = Object.keys(niveles).map(Number).sort((a, b) => a - b);


  return (
    <section className="animate-in theme-equipo">
      <SectionIntro
        id="equipo"
        title="Tu red, en un solo lugar"
        tips={[
          "Vas cobrando comisión indirecta por lo que califican las personas que invitaste (y las que invitaron ellas).",
          "El ranking, la racha y el embudo de conversión se calculan solos con la actividad de todos.",
          "Compartí tu link de invitación para que alguien nuevo se sume a tu red.",
        ]}
      />
      <SectionCover
        Icon={UsersRound}
        title="Equipo"
        subtitle="Tu red de referidos y la comisión indirecta que generan"
      />

      {loading ? (
        <PageSkeleton />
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

          {!me?.is_admin && metasConProgreso.length === 0 ? (
            <div className="mb-5 flex justify-end">
              <button
                onClick={() => exportTeamMonthPdf(mk, monthReport)}
                className="btn-ghost"
                disabled={monthReport.length === 0}
              >
                📄 Reporte del mes en PDF
              </button>
            </div>
          ) : (
          <div className="card-accent-top mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-[18px]">
              <div>
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <Target size={16} strokeWidth={2} /> Meta del equipo — {monthLabel(mk)}
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">Un objetivo grupal, todos suman al mismo número</div>
              </div>
              <button
                onClick={() => {
                  setGenerandoReporte(true);
                  exportTeamMonthPdf(mk, monthReport);
                  setGenerandoReporte(false);
                }}
                className="btn-ghost"
                disabled={generandoReporte || monthReport.length === 0}
              >
                📄 Reporte del mes en PDF
              </button>
            </div>
            <div className="p-[18px]">
              {metasConProgreso.length === 0 ? (
                <EmptyState
                  variant="chart"
                  title={
                    me?.is_admin
                      ? "Todavía no hay una meta cargada para este mes"
                      : "Todavía nadie cargó una meta para este mes"
                  }
                />
              ) : (
                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {metasConProgreso.map((m) => (
                    <div key={m.id} className="rounded-lg border border-line p-3.5">
                      <div className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
                        <span>{METAS_LABEL[m.tipo]}</span>
                        {me?.is_admin && (
                          <span className="flex gap-1.5 text-[12px] font-medium">
                            <button type="button" onClick={() => editarMetaEquipo(m)} className="text-accent hover:underline">
                              Editar
                            </button>
                            <button type="button" onClick={() => quitarMetaEquipo(m)} className="text-danger hover:underline">
                              Quitar
                            </button>
                          </span>
                        )}
                      </div>
                      <ProgressBar pct={m.pct} />
                      <div className="mt-1.5 flex items-center justify-between text-[12px]">
                        <span className="text-ink-soft">
                          {m.tipo === "comision"
                            ? `US$${fmtMoney(m.actual)} de US$${fmtMoney(m.objetivo)}`
                            : `${m.actual} de ${m.objetivo}`}
                        </span>
                        <span className="num font-semibold text-accent">{m.pct}%</span>
                      </div>
                      {m.tipo === "invitados_presentacion" && invitadosSummary.some((r) => r.cantidad > 0) && (
                        <div className="mt-3 border-t border-line pt-2.5">
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                            Quién cuánto aportó
                          </div>
                          <div className="flex flex-col gap-1">
                            {invitadosSummary
                              .filter((r) => r.cantidad > 0)
                              .map((r) => (
                                <div key={r.member_id} className="flex items-center gap-2">
                                  <ProfileLink id={r.member_id} className="flex flex-1 items-center gap-2 min-w-0">
                                    <Avatar nombre={r.nombre} url={avatars[r.member_id] ?? null} size={20} />
                                    <span className="truncate text-[12px]">{r.nombre}</span>
                                  </ProfileLink>
                                  <span className="num text-[12px] font-semibold text-ink-soft">{r.cantidad}</span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {metasEquipo.some((m) => m.tipo === "invitados_presentacion") && me && (
                <form
                  onSubmit={agregarMisInvitados}
                  className="mb-4 flex flex-wrap items-end gap-2 border-t border-line pt-3.5"
                >
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                      <Users size={12} className="mr-1 inline" strokeWidth={2} />
                      Sumar mis invitados a presentación
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={misInvitados}
                      onChange={(e) => setMisInvitados(e.target.value)}
                      className="input"
                      placeholder="Ej: 3"
                    />
                  </div>
                  <button type="submit" className="btn-primary" disabled={guardandoInvitados}>
                    {guardandoInvitados ? "Sumando…" : "Sumar"}
                  </button>
                </form>
              )}
              {me?.is_admin && (
                <form id="meta-equipo-form" onSubmit={guardarMetaEquipo} className="flex flex-wrap items-end gap-2 border-t border-line pt-3.5">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Tipo</label>
                    <select
                      value={metaForm.tipo}
                      onChange={(e) => setMetaForm({ ...metaForm, tipo: e.target.value as typeof metaForm.tipo })}
                      className="input"
                    >
                      <option value="clientes_nuevos">Clientes nuevos</option>
                      <option value="comision">Comisión (USD)</option>
                      <option value="invitados_presentacion">Invitados a presentación</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">Objetivo</label>
                    <input
                      type="number"
                      value={metaForm.objetivo}
                      onChange={(e) => setMetaForm({ ...metaForm, objetivo: e.target.value })}
                      className="input"
                      placeholder={metaForm.tipo === "comision" ? "2000" : "30"}
                    />
                  </div>
                  <button type="submit" className="btn-primary" disabled={guardandoMeta}>
                    {guardandoMeta ? "Guardando…" : metasEquipo.some((m) => m.tipo === metaForm.tipo) ? "Actualizar meta" : "Agregar meta"}
                  </button>
                </form>
              )}
            </div>
          </div>
          )}

          {me && <MetasPuntuales me={me} miembros={todos} />}

          {todos.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Estado del equipo</h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">Quién está conectado ahora y cuándo se conectó cada uno por última vez</div>
              </div>
              <div className="flex flex-col">
                {todos.map((p) => {
                  const isOnline = online.some((u) => u.id === p.id);
                  const esLider = leaderboardNuevos[0]?.owner_id === p.id && leaderboardNuevos[0].count > 0;
                  const rachaP = rachas.find((r) => r.member_id === p.id)?.streak ?? 0;
                  const frame = esLider ? "leader" : rachaP >= 3 ? "streak" : null;
                  return (
                    <div key={p.id} className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0">
                      <ProfileLink id={p.id} className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span className="relative flex-none">
                          <Avatar nombre={p.nombre} url={p.avatar_url} size={26} frame={frame} />
                          {isOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-success" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold">{p.nombre}</span>
                          {(rachaP > 0 || (p.badges_unlocked?.length ?? 0) > 0) && (
                            <span className="mt-0.5 flex items-center gap-1.5">
                              {rachaP > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold"
                                  style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
                                >
                                  🔥 {rachaP}
                                </span>
                              )}
                              {(p.badges_unlocked ?? []).map((bid) => (
                                <span key={bid} className="text-[12px]" title={bid}>
                                  {BADGE_ICONS[bid] ?? ""}
                                </span>
                              ))}
                            </span>
                          )}
                        </span>
                      </ProfileLink>
                      <span className={`flex-none text-[12px] ${isOnline ? "font-semibold text-success" : "text-ink-faint"}`}>
                        {isOnline ? "En línea" : lastSeenLabel(p.last_seen)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {puntosEquipo.length > 0 &&
            (() => {
              const totalEquipo = puntosEquipo.reduce((s, r) => s + r.puntos, 0);
              const { actual, siguiente } = nivelEquipoForPuntos(totalEquipo);
              const pct = siguiente
                ? Math.min(100, Math.round(((totalEquipo - actual.min) / (siguiente.min - actual.min)) * 100))
                : 100;
              return (
                <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
                  <div className="border-b border-line p-[18px]">
                    <div className="mb-2.5 flex items-center gap-2">
                      <span className="text-[22px]">{actual.icon}</span>
                      <div>
                        <div className="text-[15px] font-semibold">Nivel del equipo: {actual.nombre}</div>
                        <div className="text-[12px] text-ink-faint">
                          Suma de los puntos de todos — {totalEquipo.toLocaleString("es-AR")} en total
                        </div>
                      </div>
                    </div>
                    <ProgressBar pct={pct} />
                    {siguiente && (
                      <div className="mt-1.5 text-right text-[11px] text-ink-faint">
                        {totalEquipo.toLocaleString("es-AR")}/{siguiente.min.toLocaleString("es-AR")} para{" "}
                        {siguiente.icon} {siguiente.nombre}
                      </div>
                    )}
                  </div>
                  <Podio items={puntosEquipo} />
                  <div className="flex flex-col">
                {puntosEquipo.slice(3).map((r, idx) => {
                  const i = idx + 3;
                  return (
                  <div
                    key={r.member_id}
                    className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                    style={(() => {
                      const est = nivelEstilo(nivelForPuntos(r.puntos).actual);
                      return est
                        ? {
                            background: `color-mix(in srgb, ${est.color} 7%, transparent)`,
                            boxShadow: `inset 3px 0 0 ${est.color}`,
                          }
                        : undefined;
                    })()}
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
            })()}

          {metasPersonales.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <Target size={16} strokeWidth={2} /> Metas personales del equipo
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">
                  Afiliaciones del mes que cada uno eligió mostrar — {monthLabel(mk)}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 p-[18px] sm:grid-cols-2">
                {metasPersonales.map((m) => {
                  const pct = Math.min(100, Math.round((m.actual / m.objetivo) * 100));
                  return (
                    <div key={m.member_id} className="rounded-lg border border-line p-3.5">
                      <div className="mb-1.5 flex items-center gap-2">
                        <ProfileLink id={m.member_id} className="flex min-w-0 flex-1 items-center gap-2">
                          <Avatar nombre={m.nombre} url={m.avatar_url} size={22} />
                          <span className="truncate text-[13px] font-semibold">{m.nombre}</span>
                        </ProfileLink>
                        <span className="num flex-none text-[12px] font-semibold text-accent">{pct}%</span>
                      </div>
                      <ProgressBar pct={pct} />
                      <div className="mt-1.5 text-[12px] text-ink-soft">
                        {m.actual} de {m.objetivo} afiliaciones
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {me && <TeamPolls meId={me.id} isAdmin={me.is_admin} />}

          {me && <TeamFeed meId={me.id} />}

          {me && (
            <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <h3 className="mb-3 text-[15px] font-semibold">Árbol del equipo</h3>
              <TeamTree rootId={me.id} rootNombre={me.nombre} rootAvatar={me.avatar_url} rows={rows} avatars={avatars} />
            </div>
          )}

          {mejorasSemana.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <TrendingUp size={16} strokeWidth={2} /> Quién mejoró más esta semana
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">
                  Clientes nuevos cargados esta semana, comparado con el promedio semanal de cada uno en el último
                  mes — no es el que más carga en total, sino el que más creció respecto a sí mismo
                </div>
              </div>
              <div className="flex flex-col">
                {mejorasSemana.map((r) => (
                  <div
                    key={r.owner_id}
                    className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                  >
                    <ProfileLink id={r.owner_id} className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar nombre={r.nombre} url={avatars[r.owner_id] ?? null} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{r.nombre}</span>
                        <span className="block text-[12px] text-ink-faint">
                          {r.estaSemana} cliente{r.estaSemana === 1 ? "" : "s"} nuevo{r.estaSemana === 1 ? "" : "s"}{" "}
                          esta semana — venía cargando {r.promedioPrevio}/semana en promedio
                        </span>
                      </span>
                    </ProfileLink>
                    <span className="flex-none text-right">
                      <span
                        className="num block text-[13px] font-semibold"
                        style={{ color: r.crecimiento >= 0 ? "var(--success)" : "var(--danger)" }}
                      >
                        {r.crecimiento >= 0 ? "+" : ""}
                        {r.crecimiento}
                      </span>
                      <span className="block text-[11px] text-ink-faint">
                        {r.crecimiento >= 0 ? "más que su promedio" : "menos que su promedio"}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {embudo.personas.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <BarChart3 size={16} strokeWidth={2} /> Embudo de conversión — nuevo → calificado
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">
                  Estimado: días entre la fecha de alta y el mes en que calificó · {embudo.totalCalificados} cliente
                  {embudo.totalCalificados === 1 ? "" : "s"} calificados en tu red
                </div>
              </div>
              {embudo.promedioEquipo != null && (
                <div className="border-b border-line px-[18px] py-3">
                  <span className="text-[13px] text-ink-soft">Promedio del equipo: </span>
                  <span className="num text-[15px] font-semibold text-accent">{embudo.promedioEquipo} días</span>
                </div>
              )}
              <div className="flex flex-col">
                {embudo.personas.map((p) => (
                  <div
                    key={p.owner_id}
                    className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                  >
                    <ProfileLink id={p.owner_id} className="flex flex-1 items-center gap-2.5">
                      <Avatar nombre={p.nombre} url={avatars[p.owner_id] ?? null} size={24} />
                      <span className="text-[13px] font-semibold">{p.nombre}</span>
                    </ProfileLink>
                    <span className="flex-none text-[12px] text-ink-faint">
                      {p.cantidad} cliente{p.cantidad === 1 ? "" : "s"}
                    </span>
                    <span className="num w-[64px] flex-none text-right text-[13px] font-semibold text-ink">
                      {p.promedio} días
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Comisión por nivel</h3>
              </div>
              <div className="p-[18px]">
                <p className="mb-3.5 text-[13px] text-ink-soft">
                  Lo que cada uno cobra por sus propios clientes calificados es aparte (se ve en
                  Clientes). Nivel 1 son los clientes de la gente que invitaste directo, Nivel 2 los de
                  quienes invitó tu gente, y así. Solo un admin puede cambiar estos montos, desde{" "}
                  <span className="font-semibold">Admin</span>.
                </p>
                <div className="flex flex-col gap-2">
                  {nivelKeys.length === 0 ? (
                    <p className="text-[13px] text-ink-faint">Todavía no hay niveles configurados.</p>
                  ) : (
                    nivelKeys.map((k) => (
                      <div
                        key={k}
                        className="flex items-center justify-between rounded-lg border border-line px-3 py-2"
                      >
                        <span className="text-[13px] font-semibold">Nivel {k}</span>
                        <span className="num text-[13px] text-ink-soft">US${niveles[String(k)]}/calificado</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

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
                    <th className="px-3.5 py-2.5 text-left font-semibold">Nivel</th>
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
                      <td className="px-3.5 py-2.5 text-ink-faint">
                        Nivel {r.depth} · US${r.rate}/calif.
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
                    className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${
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
              <LoadingSpinner size={28} label="" />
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
                      {teamClientesVisibles.map((c) => (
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
                  {teamClientesVisibles.map((c) => (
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

                {visibleCount < teamClientesFiltrados.length && (
                  <div className="flex items-center justify-center border-t border-line p-3.5">
                    <button onClick={() => setVisibleCount((v) => v + 25)} className="btn-ghost">
                      Ver más ({teamClientesVisibles.length} de {teamClientesFiltrados.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
