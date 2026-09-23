"use client";

import { useRefreshEvent } from "@/lib/use-refresh-event";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type {
  ActividadLog,
  Cliente,
  EventoAsistencia,
  EventoCalendario,
  Finanza,
  HistoricoMensual,
  Ingreso,
  Meta,
  MetaEquipo,
  MetaPersonal,
  Profile,
  TeamActivityRow,
  TeamCommissionRow,
  TeamInvitadosRow,
  TeamMonthReportRow,
} from "@/lib/database.types";
import { sumarDias } from "@/lib/actividades";
import {
  computeStreak,
  currentMonthKey,
  daysSince,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  longestStreakInWindow,
  monthKey,
  monthLabelShort,
  pctChange,
  previousMonthKey,
  streakBadge,
  todayLocalISO,
} from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";
import KpiCarousel from "@/components/kpi-carousel";
import TradingLineChart from "@/components/trading-line-chart";
import Avatar from "@/components/avatar";
import { PageSkeleton } from "@/components/skeleton";
import { useOnlinePresence } from "@/components/online-presence";
import { quoteOfTheDay } from "@/lib/quotes";
import SectionIntro from "@/components/section-intro";
import { AlertTriangle, CalendarDays, Flame, LayoutDashboard, Target } from "lucide-react";
import EmptyState from "@/components/empty-state";
import ProfileLink from "@/components/profile-link";
import ProgressBar from "@/components/progress-bar";
import SectionCover from "@/components/section-cover";
import PrimerosPasos from "@/components/primeros-pasos";
import { loadCache, saveCache } from "@/lib/local-cache";
import DesafioSemanal from "@/components/desafio-semanal";
import PulsoDiario from "@/components/pulso-diario";
import DesafioRankings from "@/components/desafio-rankings";
import PlanDeHoy from "@/components/plan-de-hoy";
import MisionesEquipo from "@/components/misiones-equipo";
import MisionPersonalizada from "@/components/mision-personalizada";
import DesgloseNivel from "@/components/desglose-nivel";
import RankingGeneral from "@/components/ranking-general";

const DIAS_CLIENTE_VIEJO = 45;

function lastNMonthKeys(n: number) {
  const out: string[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(dd.toISOString().slice(0, 7));
  }
  return out;
}

export default function ResumenPage() {
  const supabase = createClient();
  useRefreshEvent(load);
  const [userId, setUserId] = useState<string | null>(null);
  const [miNombre, setMiNombre] = useState<string | null>(null);
  const [miNombreCompleto, setMiNombreCompleto] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [proxEvento, setProxEvento] = useState<EventoCalendario | null>(null);
  const [asistenciasProx, setAsistenciasProx] = useState<EventoAsistencia[]>([]);
  const [metaPersonal, setMetaPersonal] = useState<MetaPersonal | null>(null);
  const [metasEquipo, setMetasEquipo] = useState<MetaEquipo[]>([]);
  const [reporteMes, setReporteMes] = useState<TeamMonthReportRow[]>([]);
  const [invitadosMes, setInvitadosMes] = useState<TeamInvitadosRow[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [historico, setHistorico] = useState<HistoricoMensual[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [equipo, setEquipo] = useState<TeamCommissionRow[]>([]);
  const [referidos, setReferidos] = useState<Profile[]>([]);
  const [activity, setActivity] = useState<TeamActivityRow[]>([]);
  const [misActividades14d, setMisActividades14d] = useState<ActividadLog[]>([]);
  const [avatarsMap, setAvatarsMap] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [umbralClienteViejo, setUmbralClienteViejo] = useState<number | null>(null);
  const [usdRate, setUsdRate] = useState(1570);
  const [rachaAbierta, setRachaAbierta] = useState(false);
  const online = useOnlinePresence();
  const frase = useMemo(() => quoteOfTheDay(), []);

  type ResumenCache = {
    clientes: Cliente[];
    finanzas: Finanza[];
    ingresos: Ingreso[];
    historico: HistoricoMensual[];
    metas: Meta[];
    equipo: TeamCommissionRow[];
    referidos: Profile[];
    activity: TeamActivityRow[];
    avatarsMap: Record<string, string | null>;
    miNombre: string | null;
    miNombreCompleto: string | null;
    proxEvento: EventoCalendario | null;
    asistenciasProx: EventoAsistencia[];
    metaPersonal: MetaPersonal | null;
    metasEquipo: MetaEquipo[];
    reporteMes: TeamMonthReportRow[];
    invitadosMes: TeamInvitadosRow[];
  };

  function aplicarCacheResumen(c: ResumenCache) {
    setClientes(c.clientes);
    setFinanzas(c.finanzas);
    setIngresos(c.ingresos);
    setHistorico(c.historico);
    setMetas(c.metas);
    setEquipo(c.equipo);
    setReferidos(c.referidos);
    setActivity(c.activity);
    setAvatarsMap(c.avatarsMap);
    setMiNombre(c.miNombre);
    setMiNombreCompleto(c.miNombreCompleto);
    setProxEvento(c.proxEvento);
    setAsistenciasProx(c.asistenciasProx);
    setMetaPersonal(c.metaPersonal);
    setMetasEquipo(c.metasEquipo);
    setReporteMes(c.reporteMes);
    setInvitadosMes(c.invitadosMes);
    setLoading(false);
  }

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    setUmbralClienteViejo(Date.now() - DIAS_CLIENTE_VIEJO * 24 * 60 * 60 * 1000);

    const cacheKey = `resumen_v1_${user.id}`;
    const cacheInicial = loadCache<ResumenCache>(cacheKey);
    if (cacheInicial) aplicarCacheResumen(cacheInicial);

    const mk = currentMonthKey();
    const [
      { data: c },
      { data: f },
      { data: i },
      { data: h },
      { data: metasData },
      { data: team },
      { data: refs },
      { data: activityData },
      { data: avatarRows },
      { data: eventosProx },
      { data: metaPersonalData },
      { data: metasEquipoData },
      { data: reporteData },
      { data: invitadosData },
      { data: actividad14d },
      { data: settingsData },
    ] = await Promise.all([
      supabase.from("clientes").select("*"),
      supabase.from("finanzas").select("*"),
      supabase.from("ingresos").select("*"),
      supabase.from("historico_mensual").select("*"),
      supabase.from("metas").select("*").order("created_at", { ascending: false }),
      supabase.rpc("team_commission_summary", { target_month: mk }),
      supabase
        .from("profiles")
        .select("*")
        .eq("referred_by", user.id)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase.rpc("team_activity_summary"),
      supabase.from("profiles").select("id, nombre, avatar_url, is_admin"),
      supabase
        .from("eventos_calendario")
        .select("*")
        .gte("fecha_hora", new Date().toISOString())
        .order("fecha_hora", { ascending: true })
        .limit(1),
      supabase.from("metas_personales").select("*").eq("owner_id", user.id).eq("mes", mk).maybeSingle(),
      supabase.from("metas_equipo").select("*").eq("mes", mk),
      supabase.rpc("team_month_report", { target_month: mk }),
      supabase.rpc("team_invitados_summary", { target_month: mk }),
      supabase.from("actividad_log").select("*").eq("owner_id", user.id).gte("fecha", sumarDias(todayLocalISO(), -13)),
      supabase.from("user_settings").select("usd_rate").eq("owner_id", user.id).maybeSingle(),
    ]);
    setMisActividades14d(actividad14d ?? []);
    if (settingsData?.usd_rate) setUsdRate(settingsData.usd_rate);
    const prox = eventosProx?.[0] ?? null;
    setProxEvento(prox);
    let asistProx: EventoAsistencia[] = [];
    if (prox) {
      const { data: asist } = await supabase.from("evento_asistencia").select("*").eq("evento_id", prox.id);
      asistProx = asist ?? [];
    }
    setAsistenciasProx(asistProx);
    setMetaPersonal(metaPersonalData ?? null);
    setMetasEquipo(metasEquipoData ?? []);
    setReporteMes(reporteData ?? []);
    setInvitadosMes(invitadosData ?? []);
    setClientes(c ?? []);
    setFinanzas(f ?? []);
    setIngresos(i ?? []);
    setHistorico(h ?? []);
    setMetas(metasData ?? []);
    setEquipo(team ?? []);
    setReferidos(refs ?? []);
    setActivity(activityData ?? []);
    const avatarsMapObj = Object.fromEntries((avatarRows ?? []).map((p) => [p.id, p.avatar_url]));
    setAvatarsMap(avatarsMapObj);
    const yo = (avatarRows ?? []).find((p) => p.id === user.id);
    const miNombreVal = yo?.nombre?.split(" ")[0] ?? null;
    const miNombreCompletoVal = yo?.nombre ?? null;
    setMiNombre(miNombreVal);
    setMiNombreCompleto(miNombreCompletoVal);
    setIsAdmin(!!yo?.is_admin);
    setLoading(false);

    saveCache(cacheKey, {
      clientes: c ?? [],
      finanzas: f ?? [],
      ingresos: i ?? [],
      historico: h ?? [],
      metas: metasData ?? [],
      equipo: team ?? [],
      referidos: refs ?? [],
      activity: activityData ?? [],
      avatarsMap: avatarsMapObj,
      miNombre: miNombreVal,
      miNombreCompleto: miNombreCompletoVal,
      proxEvento: prox,
      asistenciasProx: asistProx,
      metaPersonal: metaPersonalData ?? null,
      metasEquipo: metasEquipoData ?? [],
      reporteMes: reporteData ?? [],
      invitadosMes: invitadosData ?? [],
    } satisfies ResumenCache);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mk = currentMonthKey();

  const ingresoSpreadMes = ingresos
    .filter((i) => i.tipo === "spread" && i.mes === mk)
    .reduce((s, i) => s + Number(i.monto_ars || 0), 0);
  const ingresoCpaMes = ingresos
    .filter((i) => i.tipo === "cpa" && i.mes === mk)
    .reduce((s, i) => s + Number(i.monto_ars || 0), 0);
  const ingresoTotalMes = ingresoSpreadMes + ingresoCpaMes;
  const ingresoTotalMesUsd = usdRate > 0 ? ingresoTotalMes / usdRate : 0;

  const comisionDirecta = clientes
    .filter((c) => c.calificado && c.mes_calificacion === mk)
    .reduce((s, c) => s + Number(c.comision || 0), 0);
  const comisionIndirecta = equipo.reduce((s, r) => s + Number(r.monto || 0), 0);
  const aCobrar = comisionDirecta + comisionIndirecta;

  const gastoMes = finanzas
    .filter((f) => f.tipo === "gasto" && monthKey(f.fecha) === mk)
    .reduce((s, f) => s + Number(f.monto || 0), 0);
  const ahorroMes = finanzas
    .filter((f) => f.tipo === "ahorro" && monthKey(f.fecha) === mk)
    .reduce((s, f) => s + Number(f.monto || 0), 0);
  const ahorroTotal = finanzas
    .filter((f) => f.tipo === "ahorro")
    .reduce((s, f) => s + Number(f.monto || 0), 0);

  const mkAnterior = previousMonthKey(mk);

  const clientesNuevosMes = clientes.filter((c) => monthKey(c.fecha ?? c.created_at) === mk).length;
  const clientesNuevosAnterior = clientes.filter((c) => monthKey(c.fecha ?? c.created_at) === mkAnterior).length;
  const trendClientesNuevos = pctChange(clientesNuevosMes, clientesNuevosAnterior);
  const calificadosMesCount = clientes.filter((c) => c.mes_calificacion === mk).length;
  const calificadosAnteriorCount = clientes.filter((c) => c.mes_calificacion === mkAnterior).length;
  const trendCalificadosMes = pctChange(calificadosMesCount, calificadosAnteriorCount);
  const ingresoMesAnteriorTotal = ingresos
    .filter((i) => i.mes === mkAnterior)
    .reduce((s, i) => s + Number(i.monto_ars || 0), 0);
  const gastoMesAnterior = finanzas
    .filter((f) => f.tipo === "gasto" && monthKey(f.fecha) === mkAnterior)
    .reduce((s, f) => s + Number(f.monto || 0), 0);
  const ahorroMesAnterior = finanzas
    .filter((f) => f.tipo === "ahorro" && monthKey(f.fecha) === mkAnterior)
    .reduce((s, f) => s + Number(f.monto || 0), 0);
  const trendIngreso = pctChange(ingresoTotalMes, ingresoMesAnteriorTotal);
  const trendGasto = pctChange(gastoMes, gastoMesAnterior);
  const trendAhorro = pctChange(ahorroMes, ahorroMesAnterior);

  const sinCalificar = clientes.filter((c) => !c.calificado && !c.inactivo).length;

  const clientesViejos = useMemo(
    () =>
      umbralClienteViejo == null
        ? []
        : clientes.filter(
            (c) => !c.calificado && !c.inactivo && c.fecha && new Date(c.fecha + "T00:00:00").getTime() < umbralClienteViejo,
          ),
    [clientes, umbralClienteViejo],
  );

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

  const saludo = useMemo(() => {
    const hora = new Date().getHours();
    const base = hora < 12 ? "Buen día" : hora < 20 ? "Buenas tardes" : "Buenas noches";
    if (!miNombre) return { base, detalle: null as string | null };

    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);
    const y = ayer.getFullYear();
    const m = String(ayer.getMonth() + 1).padStart(2, "0");
    const d = String(ayer.getDate()).padStart(2, "0");
    const ayerLocalISO = `${y}-${m}-${d}`;
    const clientesAyer = clientes.filter((c) => c.fecha === ayerLocalISO).length;

    const miStreak = rachas.find((r) => r.member_id === userId)?.streak ?? 0;

    const partes: string[] = [];
    if (clientesAyer > 0) {
      partes.push(`ayer cargaste ${clientesAyer} cliente${clientesAyer === 1 ? "" : "s"} nuevo${clientesAyer === 1 ? "" : "s"}`);
    }
    if (miStreak > 0) {
      partes.push(`hoy podés superar tu racha de ${miStreak} día${miStreak === 1 ? "" : "s"} 🔥`);
    } else {
      partes.push("arrancá tu racha hoy 🔥");
    }

    return { base, detalle: partes.join(" — ") };
  }, [miNombre, clientes, rachas, userId]);

  async function responderLlamada(confirmado: boolean) {
    if (!proxEvento || !userId || !miNombreCompleto) return;
    setAsistenciasProx((prev) => [
      ...prev.filter((a) => a.owner_id !== userId),
      {
        evento_id: proxEvento.id,
        owner_id: userId,
        owner_nombre: miNombreCompleto,
        confirmado,
        created_at: new Date().toISOString(),
      },
    ]);
    await supabase
      .from("evento_asistencia")
      .upsert(
        { evento_id: proxEvento.id, owner_id: userId, owner_nombre: miNombreCompleto, confirmado },
        { onConflict: "evento_id,owner_id" },
      );
  }

  const cuentaRegresiva = (() => {
    if (!proxEvento) return "";
    const ms = new Date(proxEvento.fecha_hora).getTime() - new Date().getTime();
    if (ms <= 0) return "está por empezar";
    const min = Math.floor(ms / 60000);
    const d = Math.floor(min / 1440);
    const h = Math.floor((min % 1440) / 60);
    if (d > 0) return `en ${d}d ${h}h`;
    if (h > 0) return `en ${h}h ${min % 60}min`;
    return `en ${min} min`;
  })();

  const miRacha = rachas.find((r) => r.member_id === userId);

  const actividadSemanas = useMemo(() => {
    const hoy = todayLocalISO();
    const inicioActual = sumarDias(hoy, -6);
    const inicioPrev = sumarDias(hoy, -13);
    const finPrev = sumarDias(hoy, -7);
    const actual = misActividades14d.filter((a) => a.fecha >= inicioActual && a.fecha <= hoy).reduce((s, a) => s + a.cantidad, 0);
    const previa = misActividades14d.filter((a) => a.fecha >= inicioPrev && a.fecha <= finPrev).reduce((s, a) => s + a.cantidad, 0);
    return { actual, previa };
  }, [misActividades14d]);

  const miEquipoInactivo = useMemo(() => {
    const idsMiRed = new Set(equipo.filter((e) => e.member_id !== userId).map((e) => e.member_id));
    return rachas
      .filter((r) => idsMiRed.has(r.member_id) && r.diasSinActividad != null && r.diasSinActividad >= 7)
      .sort((a, b) => (b.diasSinActividad ?? 0) - (a.diasSinActividad ?? 0));
  }, [equipo, rachas, userId]);

  const clientesViejosOrdenados = useMemo(
    () =>
      clientesViejos
        .slice()
        .sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? ""))
        .slice(0, 3),
    [clientesViejos],
  );

  type Prioridad = { titulo: string; emoji: string; texto: string; href?: string; cta?: string };
  const prioridad: Prioridad = (() => {
    if (miRacha && miRacha.streak > 0 && (miRacha.diasSinActividad ?? 0) >= 1) {
      return {
        titulo: "Tu mejor acción ahora",
        emoji: "🔥",
        texto: `Tu racha de ${miRacha.streak} día${miRacha.streak === 1 ? "" : "s"} está en juego: cargá algo hoy para mantenerla.`,
        href: "/dashboard/clientes",
        cta: "Cargar",
      };
    }
    const bajaFuerte =
      actividadSemanas.previa >= 4 && actividadSemanas.actual < actividadSemanas.previa * 0.7;
    if (bajaFuerte) {
      const caida = Math.round((1 - actividadSemanas.actual / actividadSemanas.previa) * 100);
      const faltan = Math.max(1, Math.ceil(actividadSemanas.previa / 7) - actividadSemanas.actual);
      return {
        titulo: "Oportunidad",
        emoji: "🚀",
        texto: `Tu actividad bajó ${caida}% esta semana. Para mantener tu ritmo, sumá ${faltan} actividad${faltan === 1 ? "" : "es"} hoy.`,
        href: "#plan-de-hoy",
        cta: "Ver plan de hoy",
      };
    }
    if (miEquipoInactivo.length > 0) {
      const peor = miEquipoInactivo[0];
      const otrosNombres = miEquipoInactivo.slice(1, 3).map((r) => r.nombre.split(" ")[0]);
      const listado =
        otrosNombres.length > 0
          ? `${peor.nombre.split(" ")[0]}, ${otrosNombres.join(", ")}${miEquipoInactivo.length > 3 ? ` y ${miEquipoInactivo.length - 3} más` : ""}`
          : peor.nombre.split(" ")[0];
      return {
        titulo: "Atención al equipo",
        emoji: "👥",
        texto: `${listado} lleva${miEquipoInactivo.length === 1 ? "" : "n"} ${peor.diasSinActividad} días o más sin cargar actividad.`,
        href: `/dashboard/perfil/${peor.member_id}`,
        cta: `Ver a ${peor.nombre.split(" ")[0]}`,
      };
    }
    if (proxEvento && new Date(proxEvento.fecha_hora).getTime() - new Date().getTime() < 24 * 3600 * 1000) {
      return { titulo: "Próxima llamada", emoji: "📅", texto: `Llamada grupal ${cuentaRegresiva}: ${proxEvento.titulo}.` };
    }
    if (clientesViejos.length > 0) {
      const nombres = clientesViejosOrdenados.map((c) => c.nombre.split(" ")[0]).join(", ");
      return {
        titulo: "Tu mejor acción ahora",
        emoji: "⚠️",
        texto: `Tenés ${clientesViejos.length} cliente${clientesViejos.length === 1 ? "" : "s"} sin calificar hace más de ${DIAS_CLIENTE_VIEJO} días. Si hoy contactás a ${nombres}, recuperás tus seguimientos pendientes.`,
        href: "/dashboard/clientes?viejos=1",
        cta: `Ver ${clientesViejosOrdenados.length}`,
      };
    }
    if (sinCalificar > 0) {
      return {
        titulo: "Tu mejor acción ahora",
        emoji: "🎯",
        texto: `Tenés ${sinCalificar} cliente${sinCalificar === 1 ? "" : "s"} por calificar. Seguirlos es lo que más mueve tu comisión.`,
        href: "/dashboard/clientes",
        cta: "Ver",
      };
    }
    return {
      titulo: "Tu mejor acción ahora",
      emoji: "🌱",
      texto: "Estás al día. Buen momento para sumar un cliente nuevo.",
      href: "/dashboard/clientes",
      cta: "Sumar",
    };
  })();

  const mejorRacha = useMemo(() => {
    const misFechas = activity.filter((a) => a.member_id === userId).map((a) => a.activity_date);
    return longestStreakInWindow(misFechas);
  }, [activity, userId]);

  const HITOS_RACHA = [7, 14, 30, 60, 100];
  const siguienteHitoRacha = HITOS_RACHA.find((h) => h > (miRacha?.streak ?? 0)) ?? null;

  const cargadosMes = clientes.filter((c) => monthKey(c.fecha) === mk).length;
  const metasEquipoProgreso = metasEquipo.map((m) => {
    const actual =
      m.tipo === "clientes_nuevos"
        ? reporteMes.reduce((s, r) => s + r.clientes_nuevos, 0)
        : m.tipo === "comision"
          ? reporteMes.reduce((s, r) => s + r.comision, 0)
          : invitadosMes.reduce((s, r) => s + r.cantidad, 0);
    return { ...m, actual, pct: Math.min(100, Math.round((actual / m.objetivo) * 100)) };
  });

  const semana = useMemo(() => {
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hoy = new Date();
    const hace = (n: number) => {
      const d = new Date(hoy);
      d.setDate(d.getDate() - n);
      return iso(d);
    };
    const finActual = iso(hoy);
    const iniActual = hace(6);
    const iniPrev = hace(13);
    const finPrev = hace(7);
    const en = (f: string | null, a: string, b: string) => !!f && f >= a && f <= b;
    const suma = <T,>(rows: T[], fecha: (r: T) => string | null, monto: (r: T) => number, a: string, b: string) =>
      rows.filter((r) => en(fecha(r), a, b)).reduce((s, r) => s + monto(r), 0);
    const gastos = finanzas.filter((f) => f.tipo === "gasto");
    return {
      clientes: [
        clientes.filter((c) => en(c.fecha, iniActual, finActual)).length,
        clientes.filter((c) => en(c.fecha, iniPrev, finPrev)).length,
      ],
      ingresos: [
        suma(ingresos, (i) => i.fecha, (i) => Number(i.monto_ars || 0), iniActual, finActual),
        suma(ingresos, (i) => i.fecha, (i) => Number(i.monto_ars || 0), iniPrev, finPrev),
      ],
      gastos: [
        suma(gastos, (f) => f.fecha, (f) => Number(f.monto || 0), iniActual, finActual),
        suma(gastos, (f) => f.fecha, (f) => Number(f.monto || 0), iniPrev, finPrev),
      ],
    };
  }, [clientes, ingresos, finanzas]);

  const ultimosClientes = useMemo(
    () =>
      clientes
        .slice()
        .sort((a, b) => {
          // Ordenar por la fecha real del cliente, no por cuándo se cargó
          // el registro — si no tiene fecha, cae al final del todo.
          const ka = a.fecha ?? "";
          const kb = b.fecha ?? "";
          if (ka !== kb) return kb < ka ? -1 : 1;
          return b.created_at < a.created_at ? -1 : 1;
        })
        .slice(0, 5),
    [clientes],
  );

  const metasConProgreso = useMemo(
    () =>
      metas.map((m) => {
        const ahorrado = finanzas
          .filter((f) => f.tipo === "sueno" && f.categoria === m.titulo)
          .reduce((s, f) => s + Number(f.monto || 0), 0);
        return { ...m, ahorrado, pct: Math.min(100, Math.round((ahorrado / m.monto_objetivo) * 100)) };
      }),
    [metas, finanzas],
  );

  function monthIngreso(m: string) {
    const ingresosMes = ingresos.filter((i) => i.mes === m);
    const finanzasMes = finanzas.filter((f) => monthKey(f.fecha) === m);
    const hasLive = ingresosMes.length > 0 || finanzasMes.length > 0;
    const hist = historico.find((h) => h.mes === m);
    if (hasLive) return ingresosMes.reduce((s, i) => s + Number(i.monto_ars || 0), 0);
    if (hist) return Number(hist.ingreso_spread || 0) + Number(hist.ingreso_cpa || 0);
    return 0;
  }

  const proyeccion = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const mesActual = now.getMonth() + 1;
    const mesesTranscurridos = Array.from({ length: mesActual }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
    const ytd = mesesTranscurridos.reduce((s, m) => s + monthIngreso(m), 0);
    const ultimos3 = mesesTranscurridos.slice(-3);
    const promedio = ultimos3.length ? ultimos3.reduce((s, m) => s + monthIngreso(m), 0) / ultimos3.length : 0;
    const mesesRestantes = 12 - mesActual;
    const proyectado = ytd + promedio * mesesRestantes;
    return { year, mesesRestantes, proyectado };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingresos, finanzas, historico]);

  const chartData = useMemo(() => {
    const meses = lastNMonthKeys(6);
    return meses.map((m) => {
      const ingreso = monthIngreso(m);
      return { label: monthLabelShort(m), ingreso };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingresos, finanzas, historico]);

  return (
    <section className="animate-in">
      <SectionIntro
        id="resumen"
        title="Tu punto de partida"
        tips={[
          "Acá ves de un vistazo lo del mes: ingresos, comisión a cobrar, gastos y ahorro.",
          "El gráfico de rendimiento y la proyección se arman solos con lo que vayas cargando.",
          "Usá ⌘K (o el buscador del menú) para saltar directo a un cliente o una sección.",
        ]}
      />
      <SectionCover
        Icon={LayoutDashboard}
        miniTitle="Resumen"
        title={
          <>
            {saludo.base}
            {miNombre ? `, ${miNombre}` : ""} 👋
          </>
        }
        subtitle={
          saludo.detalle ??
          new Date().toLocaleDateString("es-AR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })
        }
        footer={
          <div className="inline-flex max-w-[520px] items-start gap-2 rounded-lg bg-white/15 px-3 py-2">
            <span className="flex-none text-[13px]">✨</span>
            <p className="text-[13px] italic">&ldquo;{frase}&rdquo;</p>
          </div>
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : (
        <>
          {online.filter((u) => u.id !== userId).length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-2.5">
              <span className="relative flex h-2 w-2 flex-none">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              <div className="flex -space-x-1.5">
                {online
                  .filter((u) => u.id !== userId)
                  .slice(0, 6)
                  .map((u) => (
                    <ProfileLink key={u.id} id={u.id} className="block rounded-full ring-2 ring-surface">
                      <span title={u.nombre}>
                        <Avatar nombre={u.nombre} url={u.avatar_url} size={22} />
                      </span>
                    </ProfileLink>
                  ))}
              </div>
              <span className="text-[13px] text-ink-soft">
                {online.filter((u) => u.id !== userId).length === 1
                  ? `${online.filter((u) => u.id !== userId)[0].nombre} está en línea`
                  : `${online.filter((u) => u.id !== userId).length} personas en línea`}
              </span>
            </div>
          )}

          <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">Hoy</div>
          <div className="mb-5 rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow)]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRachaAbierta((v) => !v)}
                  className="flex flex-none items-center gap-2.5 rounded-lg bg-accent-soft px-3 py-2 text-accent transition hover:opacity-80"
                >
                  <span className="text-[20px] leading-none">🔥</span>
                  <span className="text-left">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide opacity-80">Racha</span>
                    <span className="num block text-[18px] font-bold leading-none">
                      {miRacha?.streak ?? 0} día{(miRacha?.streak ?? 0) === 1 ? "" : "s"}
                    </span>
                  </span>
                </button>
                {prioridad.href && (
                  <Link href={prioridad.href} className="btn-primary flex-none sm:hidden">
                    {prioridad.cta} →
                  </Link>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{prioridad.titulo}</div>
                <div className="text-[13px] font-medium">
                  {prioridad.emoji} {prioridad.texto}
                </div>
              </div>
              {prioridad.href && (
                <Link href={prioridad.href} className="btn-primary hidden flex-none sm:inline-flex">
                  {prioridad.cta} →
                </Link>
              )}
            </div>
            {rachaAbierta && (
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3 text-[13px]">
                <span>
                  Racha más larga: <span className="num font-semibold">{mejorRacha} día{mejorRacha === 1 ? "" : "s"}</span>
                </span>
                {siguienteHitoRacha && (
                  <span className="text-ink-soft">
                    Próximo hito: <span className="num font-semibold text-ink">{siguienteHitoRacha} días</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {metaPersonal?.objetivo_usd ? (
            <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-faint">Objetivo del mes</h3>
                <span className="num text-[13px] font-semibold text-accent">
                  {Math.min(100, Math.round((ingresoTotalMesUsd / metaPersonal.objetivo_usd) * 100))}%
                </span>
              </div>
              <ProgressBar pct={Math.min(100, Math.round((ingresoTotalMesUsd / metaPersonal.objetivo_usd) * 100))} />
              <div className="mt-1.5 text-[12px] text-ink-soft">
                US${fmtMoney(ingresoTotalMesUsd)} de US${fmtMoney(metaPersonal.objetivo_usd)}
                {ingresoTotalMesUsd < metaPersonal.objetivo_usd &&
                  ` — te faltan US$${fmtMoney(metaPersonal.objetivo_usd - ingresoTotalMesUsd)}`}
              </div>
            </div>
          ) : (
            userId && (
              <Link
                href="/dashboard/perfil?ir=meta"
                className="mb-5 flex items-center justify-between rounded-xl border border-dashed border-line bg-surface px-4 py-3 text-[13px] text-ink-soft shadow-[var(--shadow)] hover:bg-surface-2"
              >
                <span>Todavía no te pusiste un objetivo en USD para este mes</span>
                <span className="flex-none font-semibold text-accent">Definirlo →</span>
              </Link>
            )
          )}

          <PlanDeHoy />

          <MisionPersonalizada
            sinCalificar={sinCalificar}
            totalClientes={clientes.length}
            clientesNuevosMes={clientesNuevosMes}
            equipoInactivo={miEquipoInactivo}
            actividadSemanaActual={actividadSemanas.actual}
          />

          <div className="mb-2 mt-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">Tu negocio</div>
          <KpiCarousel className="mb-5">
            <KpiTile
              label="Ingresos del mes"
              value={"$" + fmtMoney(ingresoTotalMes)}
              delta={`Spread $${fmtMoney(ingresoSpreadMes)} · CPA $${fmtMoney(ingresoCpaMes)}`}
              trend={trendIngreso == null ? undefined : { pct: trendIngreso, goodDirection: "up" }}
              destacada
            />
            <KpiTile
              label="A cobrar este mes"
              value={"US$" + fmtMoney(aCobrar)}
              delta={`Directo US$${fmtMoney(comisionDirecta)} · Indirecto US$${fmtMoney(comisionIndirecta)}`}
              recibo
            />
            <KpiTile
              label="Gastos del mes"
              value={"$" + fmtMoney(gastoMes)}
              trend={trendGasto == null ? undefined : { pct: trendGasto, goodDirection: "down" }}
            />
            <KpiTile
              label="Ahorro del mes"
              value={"$" + fmtMoney(ahorroMes)}
              delta={`Acumulado $${fmtMoney(ahorroTotal)}`}
              trend={trendAhorro == null ? undefined : { pct: trendAhorro, goodDirection: "up" }}
            />
            <KpiTile
              label="Nuevos clientes del mes"
              value={clientesNuevosMes}
              delta={`${monthLabelShort(mkAnterior)}: ${clientesNuevosAnterior}`}
              trend={trendClientesNuevos == null ? undefined : { pct: trendClientesNuevos, goodDirection: "up" }}
            />
            <KpiTile
              label="Calificados del mes"
              value={calificadosMesCount}
              delta={`${monthLabelShort(mkAnterior)}: ${calificadosAnteriorCount}`}
              trend={trendCalificadosMes == null ? undefined : { pct: trendCalificadosMes, goodDirection: "up" }}
            />
            <KpiTile
              label="Clientes sin calificar"
              value={sinCalificar}
              delta="Total, todos los meses"
            />
          </KpiCarousel>

          <div className="mb-2 mt-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">Desafíos</div>
          {userId && <PrimerosPasos userId={userId} tieneClientes={clientes.length > 0} />}
          {userId && <PulsoDiario userId={userId} />}
          <DesafioSemanal />

          <div className="mb-2 mt-2 text-[12px] font-semibold uppercase tracking-wide text-ink-faint">Equipo</div>

          {rachas.some((r) => r.streak > 0) && (
            <div className="mb-5 rounded-xl border border-line bg-surface px-4 py-3 shadow-[var(--shadow)]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h3 className="flex flex-none items-center gap-1.5 text-[13px] font-semibold">
                  <Flame size={15} strokeWidth={2} /> Rachas
                </h3>
                {rachas
                  .filter((r) => r.streak > 0)
                  .slice(0, 10)
                  .map((r) => (
                    <ProfileLink
                      key={r.member_id}
                      id={r.member_id}
                      className="flex items-center gap-1.5 rounded-full border border-line py-0.5 pl-0.5 pr-2.5"
                    >
                      <Avatar nombre={r.nombre} url={avatarsMap[r.member_id] ?? null} size={20} />
                      <span className="text-[12px] font-semibold">{r.nombre.split(" ")[0]}</span>
                      <span className="num text-[12px] font-bold text-accent">
                        {streakBadge(r.streak)}
                        {r.streak}
                      </span>
                    </ProfileLink>
                  ))}
              </div>
              {inactivos.length > 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-warn">
                  <AlertTriangle size={12} strokeWidth={2} className="flex-none" />
                  {inactivos.length === 1 ? "1 persona lleva" : `${inactivos.length} personas llevan`} 7 días o más sin
                  cargar nada.
                </p>
              )}
            </div>
          )}

          {proxEvento && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <CalendarDays size={20} strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                    Próxima llamada grupal · {cuentaRegresiva}
                  </div>
                  <div className="truncate text-[15px] font-semibold">{proxEvento.titulo}</div>
                  <div className="text-[12px] text-ink-soft">
                    {fmtDateTime(proxEvento.fecha_hora)} ·{" "}
                    {asistenciasProx.filter((a) => a.confirmado).length} confirmados
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                {(() => {
                  const mia = asistenciasProx.find((a) => a.owner_id === userId);
                  return (
                    <>
                      <button
                        onClick={() => responderLlamada(true)}
                        className={mia?.confirmado === true ? "btn-primary" : "btn-ghost"}
                      >
                        {mia?.confirmado === true ? "Voy ✓" : "Voy"}
                      </button>
                      <button
                        onClick={() => responderLlamada(false)}
                        className={mia?.confirmado === false ? "btn-primary" : "btn-ghost"}
                      >
                        {mia?.confirmado === false ? "No voy ✓" : "No voy"}
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          <RankingGeneral isAdmin={isAdmin} />

          <DesafioRankings />

          {userId && <DesgloseNivel userId={userId} />}

          <MisionesEquipo isAdmin={isAdmin} />

          <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
            <h3 className="mb-3 flex items-center gap-1.5 text-[15px] font-semibold">
              <Target size={16} strokeWidth={2} /> Metas del mes
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {metaPersonal ? (
                <div className="rounded-lg border border-line p-3.5">
                  <div className="mb-1.5 font-semibold">Tu meta personal</div>
                  <ProgressBar pct={Math.min(100, Math.round((cargadosMes / metaPersonal.objetivo) * 100))} />
                  <div className="mt-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-ink-soft">
                      {cargadosMes} de {metaPersonal.objetivo} afiliaciones
                    </span>
                    <span className="num font-semibold text-accent">
                      {Math.min(100, Math.round((cargadosMes / metaPersonal.objetivo) * 100))}%
                    </span>
                  </div>
                </div>
              ) : (
                <Link
                  href="/dashboard/perfil"
                  className="flex items-center justify-between rounded-lg border border-dashed border-line p-3.5 text-[13px] text-ink-soft hover:bg-surface-2"
                >
                  <span>Todavía no te pusiste una meta este mes</span>
                  <span className="font-semibold text-accent">Definirla →</span>
                </Link>
              )}
              {metasEquipoProgreso.map((m) => (
                <div key={m.id} className="rounded-lg border border-line p-3.5">
                  <div className="mb-1.5 font-semibold">
                    Equipo · {m.tipo === "clientes_nuevos" ? "Clientes nuevos" : m.tipo === "comision" ? "Comisión" : "Invitados a presentación"}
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
                </div>
              ))}
            </div>
          </div>

          <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
            <h3 className="mb-3 text-[15px] font-semibold">Esta semana vs. la anterior</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SemanaStat label="Clientes cargados" actual={semana.clientes[0]} prev={semana.clientes[1]} fmt={(n) => String(n)} good="up" />
              <SemanaStat label="Ingresos" actual={semana.ingresos[0]} prev={semana.ingresos[1]} fmt={(n) => "$" + fmtMoney(n)} good="up" />
              <SemanaStat label="Gastos" actual={semana.gastos[0]} prev={semana.gastos[1]} fmt={(n) => "$" + fmtMoney(n)} good="down" />
            </div>
            <p className="mt-2.5 text-[12px] text-ink-faint">Últimos 7 días contra los 7 anteriores.</p>
          </div>

          <div className="card-accent-top mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">Rendimiento — últimos 6 meses</h3>
              <Link href="/dashboard/rendimiento" className="text-[12px] font-semibold text-accent">
                Ver rendimiento anual →
              </Link>
            </div>
            <p className="mb-3 -mt-2 text-[12px] text-ink-soft">Los gastos se ven en Finanzas.</p>
            <TradingLineChart data={chartData} />
            {proyeccion.mesesRestantes > 0 && proyeccion.proyectado > 0 && (
              <p className="mt-3 border-t border-line pt-3 text-[13px] text-ink-soft">
                📈 A este ritmo (promedio de los últimos 3 meses), en diciembre de {proyeccion.year} vas a llegar a{" "}
                <span className="font-semibold text-accent">${fmtMoney(proyeccion.proyectado)}</span>.
              </p>
            )}
          </div>

          {metasConProgreso.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold">Metas de ahorro</h3>
                <Link href="/dashboard/finanzas" className="text-[12px] font-semibold text-accent">
                  Ver finanzas →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {metasConProgreso.map((m) => (
                  <div key={m.id} className="rounded-lg border border-line p-3.5">
                    <div className="mb-1.5 font-semibold">{m.titulo}</div>
                    <ProgressBar pct={m.pct} />
                    <div className="mt-1.5 flex items-center justify-between text-[12px]">
                      <span className="text-ink-soft">
                        ${fmtMoney(m.ahorrado)} de ${fmtMoney(m.monto_objetivo)}
                      </span>
                      <span className="num font-semibold text-accent">{m.pct}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="flex items-center justify-between border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Últimos clientes</h3>
                <Link href="/dashboard/clientes" className="link-draw text-[12px] font-semibold text-accent">
                  Ver todos →
                </Link>
              </div>
              <div className="flex flex-col">
                {ultimosClientes.length === 0 ? (
                  <EmptyState variant="sprout" title="Todavía no cargaste clientes">
                    <Link href="/dashboard/clientes" className="mt-1 text-[13px] font-semibold text-accent">
                      Cargar el primero →
                    </Link>
                  </EmptyState>
                ) : (
                  ultimosClientes.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between border-t border-line px-[18px] py-2.5 first:border-t-0"
                    >
                      <div>
                        <div className="text-[13px] font-semibold">{c.nombre}</div>
                        <div className="text-[12px] text-ink-faint">{fmtDate(c.fecha)}</div>
                      </div>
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
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="flex items-center justify-between border-b border-line p-[18px]">
                <h3 className="text-[15px] font-semibold">Últimos referidos</h3>
                <Link href="/dashboard/equipo" className="text-[12px] font-semibold text-accent">
                  Ver equipo →
                </Link>
              </div>
              <div className="flex flex-col">
                {referidos.length === 0 ? (
                  <EmptyState
                    variant="people"
                    title="Todavía nadie se registró con tu invitación"
                    subtitle="Compartí tu link y sumá gente a tu equipo."
                  />
                ) : (
                  referidos.map((r) => (
                    <ProfileLink
                      key={r.id}
                      id={r.id}
                      className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                    >
                      <Avatar nombre={r.nombre} url={r.avatar_url} size={26} />
                      <div>
                        <div className="text-[13px] font-semibold">{r.nombre}</div>
                        <div className="text-[12px] text-ink-faint">
                          Se unió el {fmtDate(r.created_at.slice(0, 10))}
                        </div>
                      </div>
                    </ProfileLink>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}


function SemanaStat({
  label,
  actual,
  prev,
  fmt,
  good,
}: {
  label: string;
  actual: number;
  prev: number;
  fmt: (n: number) => string;
  good: "up" | "down";
}) {
  const pct = pctChange(actual, prev);
  const flat = pct == null || Math.round(pct) === 0;
  const up = (pct ?? 0) > 0;
  const bien = flat ? true : good === "up" ? up : !up;
  return (
    <div className="rounded-lg border border-line p-3.5">
      <div className="text-[12px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="num mt-1 flex items-baseline gap-2">
        <span className="text-[22px] font-bold">{fmt(actual)}</span>
        {!flat && pct != null && (
          <span className="text-[12px] font-bold" style={{ color: bien ? "var(--success)" : "var(--danger)" }}>
            {up ? "↑" : "↓"} {Math.abs(Math.round(pct))}%
          </span>
        )}
      </div>
      <div className="mt-0.5 text-[12px] text-ink-soft">Semana anterior: {fmt(prev)}</div>
    </div>
  );
}
