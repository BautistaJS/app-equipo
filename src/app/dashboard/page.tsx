"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type {
  Cliente,
  Finanza,
  HistoricoMensual,
  Ingreso,
  Meta,
  Profile,
  TeamActivityRow,
  TeamCommissionRow,
} from "@/lib/database.types";
import {
  computeStreak,
  currentMonthKey,
  daysSince,
  fmtDate,
  fmtMoney,
  monthKey,
  monthLabelShort,
  pctChange,
  previousMonthKey,
  streakBadge,
} from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";
import TradingLineChart from "@/components/trading-line-chart";
import Avatar from "@/components/avatar";
import { PageSkeleton } from "@/components/skeleton";
import { useOnlinePresence } from "@/components/online-presence";
import { quoteOfTheDay } from "@/lib/quotes";
import SectionIntro from "@/components/section-intro";
import { AlertTriangle, Flame } from "lucide-react";
import EmptyState from "@/components/empty-state";
import ProfileLink from "@/components/profile-link";
import ProgressBar from "@/components/progress-bar";
import ImportTodo from "./import-todo";
import ExportTodo from "./export-todo";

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
  const [userId, setUserId] = useState<string | null>(null);
  const [miNombre, setMiNombre] = useState<string | null>(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [historico, setHistorico] = useState<HistoricoMensual[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [equipo, setEquipo] = useState<TeamCommissionRow[]>([]);
  const [referidos, setReferidos] = useState<Profile[]>([]);
  const [activity, setActivity] = useState<TeamActivityRow[]>([]);
  const [avatarsMap, setAvatarsMap] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [umbralClienteViejo, setUmbralClienteViejo] = useState<number | null>(null);
  const online = useOnlinePresence();
  const frase = useMemo(() => quoteOfTheDay(), []);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    setUmbralClienteViejo(Date.now() - DIAS_CLIENTE_VIEJO * 24 * 60 * 60 * 1000);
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
      supabase.from("profiles").select("id, nombre, avatar_url"),
    ]);
    setClientes(c ?? []);
    setFinanzas(f ?? []);
    setIngresos(i ?? []);
    setHistorico(h ?? []);
    setMetas(metasData ?? []);
    setEquipo(team ?? []);
    setReferidos(refs ?? []);
    setActivity(activityData ?? []);
    setAvatarsMap(Object.fromEntries((avatarRows ?? []).map((p) => [p.id, p.avatar_url])));
    setMiNombre((avatarRows ?? []).find((p) => p.id === user.id)?.nombre?.split(" ")[0] ?? null);
    setLoading(false);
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

  const clientesViejos =
    umbralClienteViejo == null
      ? []
      : clientes.filter(
          (c) => !c.calificado && !c.inactivo && c.fecha && new Date(c.fecha + "T00:00:00").getTime() < umbralClienteViejo,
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
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold">
            {saludo.base}
            {miNombre ? `, ${miNombre}` : ""} 👋
          </h2>
          <div className="mt-1 text-[13px] text-ink-soft">
            {saludo.detalle ??
              new Date().toLocaleDateString("es-AR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
          </div>
          <div className="mt-2.5 inline-flex max-w-[520px] items-start gap-2 rounded-lg border border-accent/25 bg-accent-soft px-3 py-2">
            <span className="flex-none text-[12.5px]">✨</span>
            <p className="text-[12.5px] italic text-accent">&ldquo;{frase}&rdquo;</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportTodo clientes={clientes} finanzas={finanzas} ingresos={ingresos} />
          {userId && <ImportTodo userId={userId} onDone={load} />}
        </div>
      </div>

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
              <span className="text-[12.5px] text-ink-soft">
                {online.filter((u) => u.id !== userId).length === 1
                  ? `${online.filter((u) => u.id !== userId)[0].nombre} está en línea`
                  : `${online.filter((u) => u.id !== userId).length} personas en línea`}
              </span>
            </div>
          )}

          {rachas.length > 0 && (
            <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
              <div className="border-b border-line p-[18px]">
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <Flame size={16} strokeWidth={2} /> Racha de actividad
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-soft">Días seguidos cargando algo — clientes, ingresos o gastos</div>
              </div>
              <div className="flex flex-col">
                {rachas.map((r) => (
                  <div
                    key={r.member_id}
                    className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                  >
                    <ProfileLink id={r.member_id} className="flex flex-1 items-center gap-2.5">
                      <Avatar nombre={r.nombre} url={avatarsMap[r.member_id] ?? null} size={24} />
                      <span className="text-[13px] font-semibold">{r.nombre}</span>
                    </ProfileLink>
                    {r.streak > 0 ? (
                      <span className="num text-[13px] text-ink-soft">
                        {streakBadge(r.streak)} {r.streak} día{r.streak === 1 ? "" : "s"}
                      </span>
                    ) : (
                      <span className="text-[11.5px] text-ink-faint">
                        {r.diasSinActividad == null ? "Sin actividad" : `Hace ${r.diasSinActividad} día${r.diasSinActividad === 1 ? "" : "s"}`}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {inactivos.length > 0 && (
                <div className="flex items-center gap-1.5 border-t border-line bg-warn-soft px-[18px] py-2.5 text-[12px] text-warn">
                  <AlertTriangle size={14} strokeWidth={2} className="flex-none" />
                  {inactivos.length === 1 ? "1 persona lleva" : `${inactivos.length} personas llevan`} 7 días o más sin
                  cargar nada.
                </div>
              )}
            </div>
          )}

          {clientesViejos.length > 0 && (
            <Link
              href="/dashboard/clientes"
              className="mb-5 flex items-center justify-between rounded-xl border border-line px-4 py-3 text-[13px] transition-colors hover:brightness-95"
              style={{ background: "var(--warn-soft)", color: "var(--warn)" }}
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle size={15} strokeWidth={2} className="flex-none" />
                <span className="font-semibold">{clientesViejos.length}</span> cliente
                {clientesViejos.length === 1 ? "" : "s"} sin calificar hace más de {DIAS_CLIENTE_VIEJO} días
              </span>
              <span className="font-semibold">Ver →</span>
            </Link>
          )}

          <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3">
            <KpiTile
              label="Ingresos del mes"
              value={"$" + fmtMoney(ingresoTotalMes)}
              delta={`Spread $${fmtMoney(ingresoSpreadMes)} · CPA $${fmtMoney(ingresoCpaMes)}`}
              trend={trendIngreso == null ? undefined : { pct: trendIngreso, goodDirection: "up" }}
            />
            <KpiTile
              label="A cobrar este mes"
              value={"US$" + fmtMoney(aCobrar)}
              delta={`Directo US$${fmtMoney(comisionDirecta)} · Indirecto US$${fmtMoney(comisionIndirecta)}`}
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
              label="Clientes sin calificar"
              value={sinCalificar}
              delta="Total, todos los meses"
            />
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
              <p className="mt-3 border-t border-line pt-3 text-[12.5px] text-ink-soft">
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
                <Link href="/dashboard/clientes" className="text-[12px] font-semibold text-accent">
                  Ver todos →
                </Link>
              </div>
              <div className="flex flex-col">
                {ultimosClientes.length === 0 ? (
                  <EmptyState variant="sprout" title="Todavía no cargaste clientes">
                    <Link href="/dashboard/clientes" className="mt-1 text-[12.5px] font-semibold text-accent">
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
                        <div className="text-[13.5px] font-semibold">{c.nombre}</div>
                        <div className="text-[11.5px] text-ink-faint">{fmtDate(c.fecha)}</div>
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
                        <div className="text-[13.5px] font-semibold">{r.nombre}</div>
                        <div className="text-[11.5px] text-ink-faint">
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
