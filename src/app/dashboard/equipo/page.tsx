"use client";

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
  streakBadge,
} from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";
import LoadingSpinner from "@/components/loading-spinner";
import { PageSkeleton } from "@/components/skeleton";
import TeamTree from "@/components/team-tree";
import TeamFeed from "@/components/team-feed";
import TeamPolls from "@/components/team-polls";
import ProfileLink from "@/components/profile-link";
import Avatar from "@/components/avatar";
import { useOnlinePresence } from "@/components/online-presence";
import SectionIntro from "@/components/section-intro";
import { useToast } from "@/components/toast-provider";
import { exportTeamMonthPdf } from "./export-team-pdf";
import { Target, Trophy, Flame, AlertTriangle, BarChart3, TrendingUp, Users, Star } from "lucide-react";
import ProgressBar from "@/components/progress-bar";
import { BADGE_ICONS } from "@/components/badges";
import { nivelEquipoForPuntos, nivelForPuntos } from "@/lib/niveles";

function initials(nombre: string) {
  return nombre.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export default function EquipoPage() {
  const supabase = createClient();
  const [me, setMe] = useState<Profile | null>(null);
  const [rows, setRows] = useState<TeamCommissionRow[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [todos, setTodos] = useState<Pick<Profile, "id" | "nombre" | "avatar_url" | "last_seen" | "badges_unlocked">[]>([]);
  const [niveles, setNiveles] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [misPropios, setMisPropios] = useState({ qualified: 0, commission: 0, pendientes: 0 });

  const [teamClientes, setTeamClientes] = useState<TeamClienteRow[]>([]);
  const [clientesLoading, setClientesLoading] = useState(true);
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

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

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
      notify("No se pudo guardar la meta", "error");
      return;
    }
    setMetaForm({ ...metaForm, objetivo: "" });
    notify("Meta del equipo actualizada");
    load();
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
      notify("No se pudo sumar tus invitados", "error");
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

  const inactivos = rachas.filter((r) => r.diasSinActividad != null && r.diasSinActividad >= 7);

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
      <div className="mb-6">
        <h2 className="font-display text-[26px] font-semibold text-accent">Equipo</h2>
        <div className="mt-1 text-[13px] text-ink-soft">Tu red de referidos y la comisión indirecta que generan</div>
      </div>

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
                <p className="text-[13px] text-ink-faint">
                  {me?.is_admin
                    ? "Todavía no hay una meta cargada para este mes."
                    : "Todavía nadie cargó una meta para este mes."}
                </p>
              ) : (
                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {metasConProgreso.map((m) => (
                    <div key={m.id} className="rounded-lg border border-line p-3.5">
                      <div className="mb-1.5 font-semibold">{METAS_LABEL[m.tipo]}</div>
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
                    <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">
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
                <form onSubmit={guardarMetaEquipo} className="flex flex-wrap items-end gap-2 border-t border-line pt-3.5">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">Tipo</label>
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
                    <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">Objetivo</label>
                    <input
                      type="number"
                      value={metaForm.objetivo}
                      onChange={(e) => setMetaForm({ ...metaForm, objetivo: e.target.value })}
                      className="input"
                      placeholder={metaForm.tipo === "comision" ? "2000" : "30"}
                    />
                  </div>
                  <button type="submit" className="btn-primary" disabled={guardandoMeta}>
                    {guardandoMeta ? "Guardando…" : "Guardar meta"}
                  </button>
                </form>
              )}
            </div>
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

          {online.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <h3 className="mb-3 text-[15px] font-semibold">En línea ahora</h3>
              <div className="flex flex-wrap gap-2.5">
                {online.map((u) => (
                  <ProfileLink
                    key={u.id}
                    id={u.id}
                    className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-1 pl-1 pr-3"
                  >
                    <span className="relative flex-none">
                      <Avatar nombre={u.nombre} url={u.avatar_url} size={22} />
                      <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border-2 border-surface-2 bg-success" />
                    </span>
                    <span className="text-[12px] font-semibold">{u.nombre}</span>
                  </ProfileLink>
                ))}
              </div>
            </div>
          )}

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
                                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold"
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
                      <span className={`flex-none text-[11.5px] ${isOnline ? "font-semibold text-success" : "text-ink-faint"}`}>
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
                <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
                  <div className="mb-2.5 flex items-center gap-2">
                    <span className="text-[22px]">{actual.icon}</span>
                    <div>
                      <div className="text-[15px] font-semibold">Nivel del equipo: {actual.nombre}</div>
                      <div className="text-[11.5px] text-ink-faint">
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
              );
            })()}

          {puntosEquipo.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <Star size={16} strokeWidth={2} /> Puntos del equipo
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">
                  Clientes calificados, días activos, invitados aportados e insignias — nunca bajan
                </div>
              </div>
              <div className="flex flex-col">
                {puntosEquipo.map((r, i) => (
                  <div
                    key={r.member_id}
                    className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                  >
                    <span className="w-6 flex-none text-center text-[14px]">
                      {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
                    </span>
                    <ProfileLink id={r.member_id} className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar nombre={r.nombre} url={r.avatar_url} size={24} />
                      <span className="truncate text-[13px] font-semibold">{r.nombre}</span>
                      <span className="flex-none text-[13px]" title={nivelForPuntos(r.puntos).actual.nombre}>
                        {nivelForPuntos(r.puntos).actual.icon}
                      </span>
                    </ProfileLink>
                    <span className="num flex-none text-[13px] font-bold" style={{ color: "#b9791a" }}>
                      ⭐ {r.puntos.toLocaleString("es-AR")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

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
                      <div className="mt-1.5 text-[11.5px] text-ink-soft">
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

          <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <Trophy size={16} strokeWidth={2} /> Clientes nuevos del mes
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">{monthLabel(mk)} — solo tu red</div>
              </div>
              <div className="flex flex-col">
                {leaderboardNuevos.length === 0 ? (
                  <p className="p-[18px] text-[13px] text-ink-faint">Todavía nadie cargó clientes nuevos este mes.</p>
                ) : (
                  leaderboardNuevos.map((r, i) => (
                    <div
                      key={r.owner_id}
                      className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                    >
                      <span className="w-6 flex-none text-center text-[14px]">
                        {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
                      </span>
                      <ProfileLink id={r.owner_id} className="flex flex-1 items-center gap-2.5">
                        <Avatar nombre={r.nombre} url={avatars[r.owner_id] ?? null} size={24} />
                        <span className="text-[13px] font-semibold">{r.nombre}</span>
                      </ProfileLink>
                      <span className="num flex-none text-[13px] text-ink-soft">
                        {r.count} cliente{r.count === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <Flame size={16} strokeWidth={2} /> Racha de actividad
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">Días seguidos cargando algo — clientes, ingresos o gastos</div>
              </div>
              <div className="flex flex-col">
                {rachas.length === 0 ? (
                  <p className="p-[18px] text-[13px] text-ink-faint">Sin datos de actividad todavía.</p>
                ) : (
                  rachas.map((r) => (
                    <div
                      key={r.member_id}
                      className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                    >
                      <ProfileLink id={r.member_id} className="flex flex-1 items-center gap-2.5">
                        <Avatar nombre={r.nombre} url={avatars[r.member_id] ?? null} size={24} />
                        <span className="text-[13px] font-semibold">{r.nombre}</span>
                      </ProfileLink>
                      {r.streak > 0 ? (
                        <span className="num text-[13px] text-ink-soft">
                          {streakBadge(r.streak)} {r.streak} día{r.streak === 1 ? "" : "s"}
                        </span>
                      ) : (
                        <span className="text-[11.5px] text-ink-faint">
                          {r.diasSinActividad == null
                            ? "Sin actividad"
                            : `Hace ${r.diasSinActividad} día${r.diasSinActividad === 1 ? "" : "s"}`}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
              {inactivos.length > 0 && (
                <div className="flex items-center gap-1.5 border-t border-line bg-warn-soft px-[18px] py-2.5 text-[12px] text-warn">
                  <AlertTriangle size={14} strokeWidth={2} className="flex-none" />
                  {inactivos.length === 1 ? "1 persona lleva" : `${inactivos.length} personas llevan`} 7 días o más
                  sin cargar nada.
                </div>
              )}
            </div>
          </div>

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
                        <span className="block text-[11.5px] text-ink-faint">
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
                      <span className="block text-[10px] text-ink-faint">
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
                  <span className="text-[12.5px] text-ink-soft">Promedio del equipo: </span>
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
                    <span className="flex-none text-[11.5px] text-ink-faint">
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
