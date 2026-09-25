"use client";

import { loadCache, saveCache } from "@/lib/local-cache";
import { useRefreshEvent } from "@/lib/use-refresh-event";
import SectionCover from "@/components/section-cover";
import ScrollFade from "@/components/scroll-fade";
import MonthStrip from "@/components/month-strip";
import DensityToggle from "@/components/density-toggle";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Finanza, Ingreso, Meta, TeamIncomeRow, UserSettings } from "@/lib/database.types";
import { CATEGORIAS_GASTO, currentMonthKey, fmtDate, fmtMoney, monthKey, monthLabel } from "@/lib/utils";
import { Wallet, Trash2, Pencil, GripVertical } from "lucide-react";
import { useUndoDelete } from "@/lib/use-undo-delete";
import KpiTile from "@/components/kpi-tile";
import KpiCarousel from "@/components/kpi-carousel";
import Modal from "@/components/modal";
import Tooltip from "@/components/tooltip";
import EmptyState from "@/components/empty-state";
import UndoToast from "@/components/undo-toast";
import { useToast } from "@/components/toast-provider";
import SectionIntro from "@/components/section-intro";
import { TableRowsSkeleton } from "@/components/skeleton";
import ProgressBar from "@/components/progress-bar";
import ImportMovimientos from "./import-movimientos";
import ImportIngresos from "./import-ingresos";
import ImportIngresosCaptura from "./import-ingresos-captura";
import { registrarIngresoCpa, registrarIngresoSpread } from "@/lib/registrar-ingreso";

const DISTRIBUCION_BASE = [
  { nombre: "Vida", pct: 40 },
  { nombre: "Patrimonio", pct: 25 },
  { nombre: "Negocio", pct: 20 },
  { nombre: "Gustos", pct: 15 },
];

const TIPO_LABEL: Record<string, string> = {
  gasto: "Gasto",
  ahorro: "Ahorro",
  inversion: "Inversión",
  sueno: "Sueño",
};

const TIPO_BADGE: Record<string, string> = {
  gasto: "bg-danger-soft text-danger",
  ahorro: "bg-success-soft text-success",
  inversion: "bg-accent-soft text-accent",
  sueno: "bg-warn-soft text-warn",
};

function TipoBadge({ tipo }: { tipo: string }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${TIPO_BADGE[tipo] ?? "bg-surface-2 text-ink-soft"}`}
    >
      {TIPO_LABEL[tipo] ?? tipo}
    </span>
  );
}

const TIPO_MONTO_COLOR: Record<string, string> = {
  gasto: "var(--danger)",
  ahorro: "var(--success)",
  inversion: "var(--accent)",
  sueno: "var(--warn)",
};

export default function FinanzasPage() {
  const supabase = createClient();
  useRefreshEvent(load);
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [ingresos, setIngresos] = useState<Ingreso[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings>({
    owner_id: "",
    usd_rate: 1570,
    ahorro_pct_default: 20,
  });
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [equipoRanking, setEquipoRanking] = useState<TeamIncomeRow[]>([]);
  const [equipoMes, setEquipoMes] = useState(currentMonthKey());

  const [tab, setTab] = useState<"ingresos" | "ranking" | "gastos">("ingresos");
  const [tipoFiltro, setTipoFiltro] = useState("todos");
  const [mesFiltro, setMesFiltro] = useState("todos");
  const [categoriaFiltro, setCategoriaFiltro] = useState("todas");
  const [busqueda, setBusqueda] = useState("");
  const [editTarget, setEditTarget] = useState<Finanza | null>(null);
  const { toast, scheduleDelete, undo } = useUndoDelete();
  const notify = useToast();

  const [metas, setMetas] = useState<Meta[]>([]);
  const [metaForm, setMetaForm] = useState({ titulo: "", monto_objetivo: "" });
  const [asignandoId, setAsignandoId] = useState<string | null>(null);
  const [asignarMonto, setAsignarMonto] = useState("");
  const [asignando, setAsignando] = useState(false);

  const [form, setForm] = useState<{
    tipo: "gasto" | "ahorro" | "inversion" | "sueno";
    fecha: string;
    categoria: string;
    descripcion: string;
    monto: string;
  }>({
    tipo: "gasto",
    fecha: new Date().toISOString().slice(0, 10),
    categoria: "",
    descripcion: "",
    monto: "",
  });

  const [spreadForm, setSpreadForm] = useState({
    fecha: new Date().toISOString().slice(0, 10),
    monto: "",
    moneda: "ARS" as "ARS" | "USD",
    pctModo: "default" as "default" | "custom",
    pctCustom: "",
  });

  const [cpaForm, setCpaForm] = useState({
    mes: new Date().toISOString().slice(0, 7),
    monto: "",
    moneda: "ARS" as "ARS" | "USD",
  });

  type FinanzasCache = { finanzas: Finanza[]; ingresos: Ingreso[]; metas: Meta[]; userSettings: UserSettings };

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const cacheKey = `finanzas_v1_${user.id}`;
    const cacheInicial = loadCache<FinanzasCache>(cacheKey);
    if (cacheInicial) {
      setFinanzas(cacheInicial.finanzas);
      setIngresos(cacheInicial.ingresos);
      setMetas(cacheInicial.metas);
      setUserSettings(cacheInicial.userSettings);
      setLoading(false);
    }

    const [{ data: fin }, { data: ing }, { data: settings }, { data: metasData }] = await Promise.all([
      supabase.from("finanzas").select("*").order("fecha", { ascending: false }),
      supabase.from("ingresos").select("*").order("fecha", { ascending: false }),
      supabase.from("user_settings").select("*").eq("owner_id", user.id).maybeSingle(),
      supabase.from("metas").select("*").order("orden", { ascending: true }),
    ]);

    const settingsObj: UserSettings = settings ?? { owner_id: user.id, usd_rate: 1570, ahorro_pct_default: 20 };
    setFinanzas(fin ?? []);
    setIngresos(ing ?? []);
    setMetas(metasData ?? []);
    setUserSettings(settingsObj);
    setLoading(false);

    saveCache(cacheKey, { finanzas: fin ?? [], ingresos: ing ?? [], metas: metasData ?? [], userSettings: settingsObj });
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadEquipoRanking(mes: string) {
    const cacheKey = `finanzas_ranking_v1_${mes}`;
    const cacheInicial = loadCache<TeamIncomeRow[]>(cacheKey);
    if (cacheInicial) setEquipoRanking(cacheInicial);

    const { data } = await supabase.rpc("team_income_ranking", { target_month: mes });
    const rows = data ?? [];
    setEquipoRanking(rows);
    saveCache(cacheKey, rows);
  }

  useEffect(() => {
    loadEquipoRanking(equipoMes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipoMes]);

  async function saveUserSettings(next: UserSettings) {
    setUserSettings(next);
    if (!userId) return;
    await supabase.from("user_settings").upsert({ ...next, owner_id: userId });
  }

  function toArs(monto: number, moneda: "ARS" | "USD") {
    return moneda === "USD" ? monto * userSettings.usd_rate : monto;
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !form.descripcion.trim() || !form.monto) return;
    await supabase.from("finanzas").insert({
      owner_id: userId,
      tipo: form.tipo,
      fecha: form.fecha || null,
      categoria: form.categoria.trim() || null,
      descripcion: form.descripcion.trim(),
      monto: Number(form.monto),
    });
    setForm({ ...form, categoria: "", descripcion: "", monto: "" });
    notify(form.tipo === "gasto" ? "Gasto registrado" : "Ahorro registrado");
    load();
  }

  async function handleAddMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !metaForm.titulo.trim() || !metaForm.monto_objetivo) return;
    const maxOrden = metas.reduce((m, x) => Math.max(m, x.orden ?? 0), 0);
    await supabase.from("metas").insert({
      owner_id: userId,
      titulo: metaForm.titulo.trim(),
      monto_objetivo: Number(metaForm.monto_objetivo),
      orden: maxOrden + 1,
    });
    setMetaForm({ titulo: "", monto_objetivo: "" });
    notify(`Meta "${metaForm.titulo.trim()}" creada`);
    load();
  }

  function handleDeleteMeta(m: Meta) {
    setMetas((prev) => prev.filter((x) => x.id !== m.id));
    scheduleDelete(
      `Eliminaste la meta "${m.titulo}"`,
      async () => {
        await supabase.from("metas").delete().eq("id", m.id);
      },
      () => load(),
    );
  }

  const dragMetaId = useRef<string | null>(null);
  const descripcionRef = useRef<HTMLInputElement>(null);

  function enfocarFormMovimiento() {
    descripcionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    descripcionRef.current?.focus();
  }

  function handleMetaDragStart(id: string) {
    dragMetaId.current = id;
  }

  function handleMetaDragOver(e: React.DragEvent, overId: string) {
    e.preventDefault();
    if (!dragMetaId.current || dragMetaId.current === overId) return;
    const from = metas.findIndex((m) => m.id === dragMetaId.current);
    const to = metas.findIndex((m) => m.id === overId);
    if (from === -1 || to === -1) return;
    const next = metas.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setMetas(next);
  }

  async function handleMetaDragEnd() {
    dragMetaId.current = null;
    await Promise.all(metas.map((m, i) => supabase.from("metas").update({ orden: i }).eq("id", m.id)));
  }

  function abrirAsignar(m: Meta) {
    setAsignandoId(m.id);
    setAsignarMonto("");
  }

  async function confirmarAsignar(m: Meta) {
    if (!userId || !asignarMonto || Number(asignarMonto) <= 0) return;
    setAsignando(true);
    await supabase.from("finanzas").insert({
      owner_id: userId,
      tipo: "sueno",
      fecha: new Date().toISOString().slice(0, 10),
      categoria: m.titulo,
      descripcion: "Asignado desde tu ahorro acumulado",
      monto: Number(asignarMonto),
    });
    setAsignando(false);
    setAsignandoId(null);
    notify(`Asignaste $${fmtMoney(Number(asignarMonto))} a "${m.titulo}"`);
    load();
  }

  function handleDelete(f: Finanza) {
    setFinanzas((prev) => prev.filter((x) => x.id !== f.id));
    scheduleDelete(
      `Eliminaste "${f.descripcion}"`,
      async () => {
        await supabase.from("finanzas").delete().eq("id", f.id);
      },
      () => load(),
    );
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    await supabase
      .from("finanzas")
      .update({
        tipo: editTarget.tipo,
        fecha: editTarget.fecha,
        categoria: editTarget.categoria,
        descripcion: editTarget.descripcion,
        monto: editTarget.monto,
      })
      .eq("id", editTarget.id);
    setEditTarget(null);
    load();
  }

  const spreadPct =
    spreadForm.pctModo === "custom" ? Number(spreadForm.pctCustom) || 0 : userSettings.ahorro_pct_default;
  const spreadMontoArs = toArs(Number(spreadForm.monto) || 0, spreadForm.moneda);
  const distribucion = userSettings.distribucion ?? null;
  const distTotalPct = (distribucion ?? []).reduce((s, a) => s + (Number(a.pct) || 0), 0);
  const mesActual = currentMonthKey();
  const ingresoMesArs = ingresos.filter((i) => i.mes === mesActual).reduce((s, i) => s + Number(i.monto_ars || 0), 0);
  const repartir = (monto: number) =>
    (distribucion ?? []).map((a) => ({ nombre: a.nombre, monto: Math.round(monto * ((Number(a.pct) || 0) / 100) * 100) / 100 }));
  const spreadAhorroPreview = Math.round(spreadMontoArs * (spreadPct / 100) * 100) / 100;

  async function handleAddSpread(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !spreadForm.monto) return;
    await registrarIngresoSpread(supabase, {
      ownerId: userId,
      fecha: spreadForm.fecha,
      monto: Number(spreadForm.monto),
      moneda: spreadForm.moneda,
      usdRate: userSettings.usd_rate,
      ahorroPct: spreadPct,
    });

    setSpreadForm({ ...spreadForm, monto: "" });
    notify("Ingreso de spread registrado");
    load();
    loadEquipoRanking(equipoMes);
  }

  async function handleAddCpa(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !cpaForm.monto) return;
    await registrarIngresoCpa(supabase, {
      ownerId: userId,
      mes: cpaForm.mes,
      monto: Number(cpaForm.monto),
      moneda: cpaForm.moneda,
      usdRate: userSettings.usd_rate,
    });

    setCpaForm({ ...cpaForm, monto: "" });
    notify("Ingreso CPA registrado");
    load();
    loadEquipoRanking(equipoMes);
  }

  function handleDeleteIngreso(i: Ingreso) {
    setIngresos((prev) => prev.filter((x) => x.id !== i.id));
    scheduleDelete(
      i.tipo === "spread" ? `Eliminaste el ingreso de ${fmtDate(i.fecha)}` : `Eliminaste el CPA de ${monthLabel(i.mes)}`,
      async () => {
        await supabase.from("ingresos").delete().eq("id", i.id);
        loadEquipoRanking(equipoMes);
      },
      () => {
        load();
        loadEquipoRanking(equipoMes);
      },
    );
  }

  const meses = useMemo(
    () => Array.from(new Set(finanzas.map((f) => monthKey(f.fecha)).filter(Boolean) as string[])).sort().reverse(),
    [finanzas],
  );
  const sinFechaCount = useMemo(() => finanzas.filter((f) => !f.fecha).length, [finanzas]);

  const categoriasPresentes = useMemo(
    () => Array.from(new Set(finanzas.map((f) => f.categoria).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b, "es")),
    [finanzas],
  );

  const filtrados = useMemo(() => {
    let rows = finanzas.slice();
    if (tipoFiltro !== "todos") rows = rows.filter((f) => f.tipo === tipoFiltro);
    if (mesFiltro === "sin_fecha") rows = rows.filter((f) => !f.fecha);
    else if (mesFiltro !== "todos") rows = rows.filter((f) => monthKey(f.fecha) === mesFiltro);
    if (categoriaFiltro !== "todas") rows = rows.filter((f) => f.categoria === categoriaFiltro);
    if (busqueda.trim()) {
      const q = busqueda.trim().toLowerCase();
      rows = rows.filter((f) => f.descripcion.toLowerCase().includes(q));
    }
    return rows;
  }, [finanzas, tipoFiltro, mesFiltro, categoriaFiltro, busqueda]);

  // Agrupa los movimientos filtrados por día (como un extracto bancario), con el total de
  // cada día y un acumulado corrido desde el movimiento más viejo del filtro hasta ese día.
  const gruposPorDia = useMemo(() => {
    const porDiaTotal = new Map<string, number>();
    for (const f of filtrados) {
      if (!f.fecha) continue;
      porDiaTotal.set(f.fecha, (porDiaTotal.get(f.fecha) ?? 0) + Number(f.monto || 0));
    }
    const acumuladoPorDia = new Map<string, number>();
    let running = 0;
    for (const d of Array.from(porDiaTotal.keys()).sort()) {
      running += porDiaTotal.get(d)!;
      acumuladoPorDia.set(d, running);
    }
    const grupos: { fecha: string; items: Finanza[]; totalDia: number; acumulado: number }[] = [];
    const sinFecha: Finanza[] = [];
    for (const f of filtrados) {
      if (!f.fecha) {
        sinFecha.push(f);
        continue;
      }
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.fecha === f.fecha) {
        ultimo.items.push(f);
      } else {
        grupos.push({ fecha: f.fecha, items: [f], totalDia: porDiaTotal.get(f.fecha)!, acumulado: acumuladoPorDia.get(f.fecha)! });
      }
    }
    return { grupos, sinFecha };
  }, [filtrados]);

  const totalPorTipo = (tipo: string) =>
    finanzas.filter((f) => f.tipo === tipo).reduce((s, f) => s + Number(f.monto || 0), 0);

  const ahorroSinAsignar = totalPorTipo("ahorro") - totalPorTipo("sueno");

  const gastosPorCategoria = useMemo(() => {
    const map = new Map<string, number>();
    finanzas
      .filter((f) => f.tipo === "gasto")
      .forEach((f) => {
        const cat = f.categoria || "Sin categoría";
        map.set(cat, (map.get(cat) || 0) + Number(f.monto || 0));
      });
    return Array.from(map.entries())
      .map(([categoria, monto]) => ({ categoria, monto }))
      .sort((a, b) => b.monto - a.monto);
  }, [finanzas]);
  const maxGastoCategoria = Math.max(1, ...gastosPorCategoria.map((c) => c.monto));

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

  const spreadEntries = ingresos.filter((i) => i.tipo === "spread").sort((a, b) => (b.fecha < a.fecha ? -1 : 1));
  const cpaEntries = ingresos.filter((i) => i.tipo === "cpa").sort((a, b) => (b.mes < a.mes ? -1 : 1));

  const ranking = useMemo(() => {
    const mesesSet = new Set<string>([
      ...ingresos.map((i) => i.mes),
      ...finanzas.map((f) => monthKey(f.fecha)).filter(Boolean) as string[],
    ]);
    const rows = Array.from(mesesSet).map((mk) => {
      const spread = ingresos.filter((i) => i.tipo === "spread" && i.mes === mk).reduce((s, i) => s + Number(i.monto_ars || 0), 0);
      const cpa = ingresos.filter((i) => i.tipo === "cpa" && i.mes === mk).reduce((s, i) => s + Number(i.monto_ars || 0), 0);
      const gasto = finanzas.filter((f) => f.tipo === "gasto" && monthKey(f.fecha) === mk).reduce((s, f) => s + Number(f.monto || 0), 0);
      return { mes: mk, spread, cpa, total: spread + cpa, gasto, saldo: spread + cpa - gasto };
    });
    return rows.sort((a, b) => b.total - a.total);
  }, [ingresos, finanzas]);

  return (
    <section className="animate-in theme-finanzas">
      <SectionIntro
        id="finanzas"
        title="Tus números personales"
        tips={[
          "Cargá el spread diario y el CPA mensual — el ahorro automático se calcula solo.",
          "Anotá tus gastos por categoría para ver en qué se te va la plata cada mes.",
          "Armá metas de ahorro con un objetivo en pesos y mirá el progreso en una barra.",
        ]}
      />
      <SectionCover
        Icon={Wallet}
        title="Finanzas"
        subtitle="Ingresos, gastos, ahorros, inversiones y sueños"
        motivo="topo"
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-0.5 rounded-lg bg-surface-2 p-[3px]">
          {(
            [
              ["ingresos", "Ingresos"],
              ["ranking", "Ranking del equipo"],
              ["gastos", "Gastos y ahorros"],
            ] as [typeof tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${
                tab === id ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {userId && (
          <div className="flex flex-wrap items-center gap-2">
            <DensityToggle />
            <ImportIngresos userId={userId} usdRate={userSettings.usd_rate} onDone={() => { load(); loadEquipoRanking(equipoMes); }} />
            <ImportIngresosCaptura userId={userId} usdRate={userSettings.usd_rate} onDone={() => { load(); loadEquipoRanking(equipoMes); }} />
            <ImportMovimientos userId={userId} onDone={load} />
          </div>
        )}
      </div>

      {tab === "ingresos" && (
      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
          <div className="border-b border-line p-[18px]">
            <h3 className="text-[15px] font-semibold">Ingreso diario — Spread</h3>
            <div className="mt-0.5 text-[12px] text-ink-soft">Se separa un % para el ahorro apenas cae</div>
          </div>
          <form onSubmit={handleAddSpread} className="grid grid-cols-2 gap-2.5 p-[18px]">
            <Field label="Fecha">
              <input
                type="date"
                required
                value={spreadForm.fecha}
                onChange={(e) => setSpreadForm({ ...spreadForm, fecha: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Ingreso del día">
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={spreadForm.monto}
                onChange={(e) => setSpreadForm({ ...spreadForm, monto: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Moneda">
              <select
                value={spreadForm.moneda}
                onChange={(e) => setSpreadForm({ ...spreadForm, moneda: e.target.value as "ARS" | "USD" })}
                className="input"
              >
                <option value="ARS">Pesos (ARS)</option>
                <option value="USD">Dólares (USD)</option>
              </select>
            </Field>
            <Field label="1 USD = $ ARS">
              <input
                type="number"
                step="1"
                min="1"
                value={userSettings.usd_rate}
                onChange={(e) => saveUserSettings({ ...userSettings, usd_rate: Number(e.target.value) || 1 })}
                className="input"
              />
            </Field>
            <Field label="% a ahorro">
              <select
                value={spreadForm.pctModo}
                onChange={(e) => setSpreadForm({ ...spreadForm, pctModo: e.target.value as "default" | "custom" })}
                className="input"
              >
                <option value="default">{userSettings.ahorro_pct_default}% (default)</option>
                <option value="custom">Personalizado…</option>
              </select>
            </Field>
            {spreadForm.pctModo === "custom" ? (
              <Field label="% personalizado">
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  value={spreadForm.pctCustom}
                  onChange={(e) => setSpreadForm({ ...spreadForm, pctCustom: e.target.value })}
                  className="input"
                  placeholder="Ej: 30"
                />
              </Field>
            ) : (
              <Field label="% por defecto">
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  value={userSettings.ahorro_pct_default}
                  onChange={(e) =>
                    saveUserSettings({ ...userSettings, ahorro_pct_default: Number(e.target.value) || 0 })
                  }
                  className="input"
                />
              </Field>
            )}
            <div className="col-span-2 rounded-lg border border-line p-3">
              <label className="flex items-center gap-2 text-[13px] font-semibold text-ink-soft">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={!!distribucion}
                  onChange={(e) => saveUserSettings({ ...userSettings, distribucion: e.target.checked ? DISTRIBUCION_BASE : null })}
                />
                Calcular distribución por áreas
              </label>
              {distribucion && (
                <div className="mt-2.5 flex flex-col gap-2">
                  {distribucion.map((a, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        className="input"
                        value={a.nombre}
                        onChange={(e) =>
                          saveUserSettings({
                            ...userSettings,
                            distribucion: distribucion.map((x, i) => (i === idx ? { ...x, nombre: e.target.value } : x)),
                          })
                        }
                      />
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className="input w-[76px] flex-none"
                        value={a.pct}
                        onChange={(e) =>
                          saveUserSettings({
                            ...userSettings,
                            distribucion: distribucion.map((x, i) => (i === idx ? { ...x, pct: Number(e.target.value) || 0 } : x)),
                          })
                        }
                      />
                      <span className="text-[12px] text-ink-faint">%</span>
                      <button
                        type="button"
                        className="icon-btn flex-none text-danger"
                        onClick={() => saveUserSettings({ ...userSettings, distribucion: distribucion.filter((_, i) => i !== idx) })}
                      >
                        <Trash2 size={14} strokeWidth={2} />
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-[12px]">
                    <button
                      type="button"
                      className="font-semibold text-accent"
                      onClick={() => saveUserSettings({ ...userSettings, distribucion: [...distribucion, { nombre: "Nueva área", pct: 0 }] })}
                    >
                      + Agregar área
                    </button>
                    <span className={distTotalPct === 100 ? "font-semibold text-success" : "font-semibold text-warn"}>
                      Suma {distTotalPct}%{distTotalPct === 100 ? " ✓" : " — tiene que dar 100%"}
                    </span>
                  </div>
                  {spreadMontoArs > 0 && (
                    <div className="grid grid-cols-2 gap-1.5 text-[12px]">
                      {repartir(spreadMontoArs).map((r) => (
                        <div key={r.nombre} className="flex justify-between rounded-md bg-surface-2 px-2.5 py-1.5">
                          <span>{r.nombre}</span>
                          <span className="num font-semibold">${fmtMoney(r.monto)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-line pt-2 text-[12px] text-ink-soft">
                    Este mes ({monthLabel(mesActual)}): ingresaron <span className="num font-semibold">${fmtMoney(ingresoMesArs)}</span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {repartir(ingresoMesArs).map((r) => (
                        <div key={r.nombre} className="flex justify-between rounded-md bg-surface-2 px-2.5 py-1.5">
                          <span>{r.nombre}</span>
                          <span className="num font-semibold text-ink">${fmtMoney(r.monto)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="col-span-2 flex items-center justify-between rounded-lg bg-accent-soft px-3.5 py-2.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-accent">
                  {spreadPct}% a ahorro (ARS)
                </div>
                <div className="num text-[18px] font-semibold text-accent">${fmtMoney(spreadAhorroPreview)}</div>
              </div>
              <button type="submit" className="btn-primary">
                Registrar ingreso
              </button>
            </div>
          </form>
          <ScrollFade innerClassName="border-t border-line">
            <table className="zebra w-full text-[13px]">
              <thead>
                <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                  <Th>Fecha</Th>
                  <Th>Original</Th>
                  <Th>En ARS</Th>
                  <Th>% ahorro</Th>
                  <Th>Ahorro</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {spreadEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-ink-faint">
                      Sin ingresos de spread todavía.
                    </td>
                  </tr>
                ) : (
                  spreadEntries.map((i) => (
                    <tr key={i.id} className="border-t border-line hover:bg-surface-2">
                      <Td>{fmtDate(i.fecha)}</Td>
                      <Td className="num">
                        {i.moneda === "USD" ? "US$" : "$"}
                        {fmtMoney(i.monto_original)}
                      </Td>
                      <Td className="num">${fmtMoney(i.monto_ars)}</Td>
                      <Td className="text-ink-faint">{i.ahorro_pct}%</Td>
                      <Td className="num" style={{ color: "var(--success)" }}>
                        ${fmtMoney(i.ahorro_monto)}
                      </Td>
                      <Td>
                        <Tooltip label="Eliminar">
                          <button onClick={() => handleDeleteIngreso(i)} className="icon-btn text-danger">
                            <Trash2 size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollFade>
        </div>

        <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
          <div className="border-b border-line p-[18px]">
            <h3 className="text-[15px] font-semibold">Ingreso mensual — CPA</h3>
            <div className="mt-0.5 text-[12px] text-ink-soft">Comisión mensual por cuentas calificadas</div>
          </div>
          <form onSubmit={handleAddCpa} className="grid grid-cols-2 gap-2.5 p-[18px]">
            <Field label="Mes">
              <input
                type="month"
                required
                value={cpaForm.mes}
                onChange={(e) => setCpaForm({ ...cpaForm, mes: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Monto CPA">
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={cpaForm.monto}
                onChange={(e) => setCpaForm({ ...cpaForm, monto: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Moneda" className="col-span-2">
              <select
                value={cpaForm.moneda}
                onChange={(e) => setCpaForm({ ...cpaForm, moneda: e.target.value as "ARS" | "USD" })}
                className="input"
              >
                <option value="ARS">Pesos (ARS)</option>
                <option value="USD">Dólares (USD)</option>
              </select>
            </Field>
            <div className="col-span-2 flex justify-end">
              <button type="submit" className="btn-primary">
                Registrar CPA
              </button>
            </div>
          </form>
          <ScrollFade innerClassName="border-t border-line">
            <table className="zebra w-full text-[13px]">
              <thead>
                <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                  <Th>Mes</Th>
                  <Th>Original</Th>
                  <Th>En ARS</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {cpaEntries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-ink-faint">
                      Sin ingresos CPA todavía.
                    </td>
                  </tr>
                ) : (
                  cpaEntries.map((i) => (
                    <tr key={i.id} className="border-t border-line hover:bg-surface-2">
                      <Td className="font-semibold">{monthLabel(i.mes)}</Td>
                      <Td className="num">
                        {i.moneda === "USD" ? "US$" : "$"}
                        {fmtMoney(i.monto_original)}
                      </Td>
                      <Td className="num">${fmtMoney(i.monto_ars)}</Td>
                      <Td>
                        <Tooltip label="Eliminar">
                          <button onClick={() => handleDeleteIngreso(i)} className="icon-btn text-danger">
                            <Trash2 size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollFade>
        </div>
      </div>
      )}

      {tab === "ranking" && (
      <>
      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line p-[18px]">
          <div>
            <h3 className="text-[15px] font-semibold">Ranking general — cuánto vamos ganando</h3>
            <div className="mt-0.5 text-[12px] text-ink-soft">
              Todo el equipo, por nombre de cuenta. Solo se comparte ingreso (spread + CPA), no gastos.
            </div>
          </div>
          <MonthStrip value={equipoMes} onChange={setEquipoMes} className="w-full sm:w-auto sm:max-w-[280px]" />
        </div>

        {equipoRanking.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-ink-faint">
            Sin ingresos cargados por el equipo en {monthLabel(equipoMes)}.
          </p>
        ) : (
          <>
            <ScrollFade className="hidden sm:block" innerClassName="border-t border-line">
              <table className="zebra w-full text-[13px]">
                <thead>
                  <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <Th>#</Th>
                    <Th>Cuenta</Th>
                    <Th>Spread</Th>
                    <Th>CPA</Th>
                    <Th>Total</Th>
                  </tr>
                </thead>
                <tbody>
                  {equipoRanking.map((r, idx) => (
                    <tr
                      key={r.member_id}
                      className={`border-t border-line hover:bg-surface-2 ${r.member_id === userId ? "bg-accent-soft/40" : ""}`}
                    >
                      <Td className="text-ink-faint">{idx + 1}</Td>
                      <Td className="font-semibold">
                        {r.nombre}
                        {r.member_id === userId ? " (vos)" : ""}
                      </Td>
                      <Td className="num">${fmtMoney(r.spread)}</Td>
                      <Td className="num">${fmtMoney(r.cpa)}</Td>
                      <Td className="num font-semibold">${fmtMoney(r.total)}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollFade>

            <div className="flex flex-col gap-2 border-t border-line p-[18px] sm:hidden">
              {equipoRanking.map((r, idx) => (
                <div
                  key={r.member_id}
                  className={`rounded-lg border border-line p-3 ${r.member_id === userId ? "bg-accent-soft" : "bg-surface"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {idx + 1}. {r.nombre}
                      {r.member_id === userId ? " (vos)" : ""}
                    </span>
                    <span className="num font-semibold">${fmtMoney(r.total)}</span>
                  </div>
                  <div className="mt-1 text-[12px] text-ink-soft">
                    Spread ${fmtMoney(r.spread)} · CPA ${fmtMoney(r.cpa)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">Tu ranking mensual</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">Tus meses ordenados de mayor a menor ingreso (spread + CPA)</div>
        </div>
        {ranking.length === 0 ? (
          <div className="border-t border-line">
            <EmptyState
              variant="chart"
              title="Todavía no hay ingresos cargados"
              subtitle="Cargá tu spread o CPA y armamos el ranking de tus meses."
            />
          </div>
        ) : (
          <>
            <ScrollFade className="hidden sm:block" innerClassName="border-t border-line">
              <table className="zebra w-full text-[13px]">
                <thead>
                  <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <Th>#</Th>
                    <Th>Mes</Th>
                    <Th>Spread</Th>
                    <Th>CPA</Th>
                    <Th>Ingreso total</Th>
                    <Th>Gastos</Th>
                    <Th>Saldo</Th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((r, idx) => (
                    <tr key={r.mes} className="border-t border-line hover:bg-surface-2">
                      <Td className="text-ink-faint">{idx + 1}</Td>
                      <Td className="font-semibold">{monthLabel(r.mes)}</Td>
                      <Td className="num">${fmtMoney(r.spread)}</Td>
                      <Td className="num">${fmtMoney(r.cpa)}</Td>
                      <Td className="num font-semibold">${fmtMoney(r.total)}</Td>
                      <Td className="num" style={{ color: "var(--danger)" }}>
                        ${fmtMoney(r.gasto)}
                      </Td>
                      <Td className="num" style={{ color: r.saldo >= 0 ? "var(--success)" : "var(--danger)" }}>
                        ${fmtMoney(r.saldo)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollFade>

            <div className="flex flex-col gap-2 border-t border-line p-[18px] sm:hidden">
              {ranking.map((r, idx) => (
                <div key={r.mes} className="rounded-lg border border-line p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {idx + 1}. {monthLabel(r.mes)}
                    </span>
                    <span className="num font-semibold">${fmtMoney(r.total)}</span>
                  </div>
                  <div className="mt-1 text-[12px] text-ink-soft">
                    Spread ${fmtMoney(r.spread)} · CPA ${fmtMoney(r.cpa)}
                  </div>
                  <div className="mt-1 text-[12px]">
                    <span style={{ color: "var(--danger)" }}>Gastos ${fmtMoney(r.gasto)}</span>
                    {" · "}
                    <span style={{ color: r.saldo >= 0 ? "var(--success)" : "var(--danger)" }}>
                      Saldo ${fmtMoney(r.saldo)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      </>
      )}

      {tab === "gastos" && (
      <>
      <form
        onSubmit={handleAdd}
        className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]"
      >
        <Field label="Tipo">
          <select
            value={form.tipo}
            onChange={(e) => setForm({ ...form, tipo: e.target.value as typeof form.tipo })}
            className="input"
          >
            <option value="gasto">Gasto</option>
            <option value="ahorro">Ahorro</option>
            <option value="inversion">Inversión</option>
            <option value="sueno">Sueño</option>
          </select>
        </Field>
        <Field label="Fecha">
          <input
            type="date"
            required
            value={form.fecha}
            onChange={(e) => setForm({ ...form, fecha: e.target.value })}
            className="input"
          />
        </Field>
        <Field label="Categoría">
          <input
            list={form.tipo === "sueno" ? "metas-titulos" : "categorias"}
            value={form.categoria}
            onChange={(e) => setForm({ ...form, categoria: e.target.value })}
            className="input"
            placeholder={form.tipo === "sueno" ? "Nombre de la meta…" : "Ej: Verdulería…"}
          />
          <datalist id="categorias">
            {CATEGORIAS_GASTO.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <datalist id="metas-titulos">
            {metas.map((m) => (
              <option key={m.id} value={m.titulo} />
            ))}
          </datalist>
        </Field>
        <Field label="Descripción" className="col-span-2">
          <input
            ref={descripcionRef}
            required
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            className="input"
            placeholder="Ej: Renta casa…"
          />
        </Field>
        <Field label="Monto (ARS)">
          <input
            type="number"
            step="0.01"
            required
            value={form.monto}
            onChange={(e) => setForm({ ...form, monto: e.target.value })}
            className="input"
          />
        </Field>
        <div className="flex items-end justify-end">
          <button type="submit" className="btn-primary">
            Agregar movimiento
          </button>
        </div>
      </form>

      <KpiCarousel className="mb-5">
        <KpiTile label="Total gastos" value={"$" + fmtMoney(totalPorTipo("gasto"))} />
        <KpiTile label="Total ahorros" value={"$" + fmtMoney(totalPorTipo("ahorro"))} />
        <KpiTile label="Total inversión" value={"$" + fmtMoney(totalPorTipo("inversion"))} />
        <KpiTile label="Total sueños" value={"$" + fmtMoney(totalPorTipo("sueno"))} />
      </KpiCarousel>

      <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Metas de ahorro</h3>
        <p className="mb-1 text-[12px] text-ink-soft">
          Tocá &ldquo;Asignar&rdquo; en una meta para mover plata de tu ahorro acumulado hacia esa
          meta puntual (o cargá un movimiento tipo &ldquo;Sueño&rdquo; a mano, más abajo).
        </p>
        <p className="mb-3.5 text-[12px] font-semibold text-accent">
          Ahorro sin asignar a ninguna meta: ${fmtMoney(ahorroSinAsignar)}
        </p>

        <form onSubmit={handleAddMeta} className="mb-4 grid grid-cols-[1fr_140px_auto] gap-2.5">
          <input
            value={metaForm.titulo}
            onChange={(e) => setMetaForm({ ...metaForm, titulo: e.target.value })}
            placeholder="Ej: Viaje a Bariloche"
            required
            className="input"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            value={metaForm.monto_objetivo}
            onChange={(e) => setMetaForm({ ...metaForm, monto_objetivo: e.target.value })}
            placeholder="Monto objetivo"
            required
            className="input"
          />
          <button type="submit" className="btn-primary">
            + Meta
          </button>
        </form>

        {metasConProgreso.length === 0 ? (
          <EmptyState
            variant="wallet"
            title="Todavía no cargaste ninguna meta"
            subtitle="Ponete un objetivo de ahorro y seguí tu progreso."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {metasConProgreso.map((m) => (
              <div
                key={m.id}
                draggable
                onDragStart={() => handleMetaDragStart(m.id)}
                onDragOver={(e) => handleMetaDragOver(e, m.id)}
                onDragEnd={handleMetaDragEnd}
                className="cursor-grab rounded-lg border border-line p-3.5 active:cursor-grabbing"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <GripVertical size={14} className="flex-none text-ink-faint" />
                    {m.titulo}
                  </span>
                  <Tooltip label="Eliminar meta">
                    <button onClick={() => handleDeleteMeta(m)} className="icon-btn text-danger flex-none">
                      <Trash2 size={14} strokeWidth={2} />
                    </button>
                  </Tooltip>
                </div>
                <ProgressBar pct={m.pct} />
                <div className="mt-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-ink-soft">
                    ${fmtMoney(m.ahorrado)} de ${fmtMoney(m.monto_objetivo)}
                  </span>
                  <span className="num font-semibold text-accent">{m.pct}%</span>
                </div>
                {asignandoId === m.id ? (
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max={ahorroSinAsignar > 0 ? ahorroSinAsignar : undefined}
                      value={asignarMonto}
                      onChange={(e) => setAsignarMonto(e.target.value)}
                      placeholder={`Máx. $${fmtMoney(ahorroSinAsignar)}`}
                      className="input"
                      autoFocus
                    />
                    <button
                      onClick={() => confirmarAsignar(m)}
                      disabled={asignando}
                      className="btn-primary flex-none px-2.5 py-1.5 text-[12px]"
                    >
                      OK
                    </button>
                    <button
                      onClick={() => setAsignandoId(null)}
                      className="btn-ghost flex-none px-2.5 py-1.5 text-[12px]"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <button onClick={() => abrirAsignar(m)} className="btn-ghost mt-2.5 w-full text-[12px]">
                    Asignar desde ahorro
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
          <div className="flex flex-wrap items-center gap-2.5 p-[18px] pb-3">
            <div className="flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
              {(
                [
                  ["todos", "Todos"],
                  ["gasto", "Gastos"],
                  ["ahorro", "Ahorros"],
                  ["inversion", "Inversión"],
                  ["sueno", "Sueños"],
                ] as [string, string][]
              ).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setTipoFiltro(v)}
                  className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${
                    tipoFiltro === v ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              value={categoriaFiltro}
              onChange={(e) => setCategoriaFiltro(e.target.value)}
              className="input w-auto"
            >
              <option value="todas">Todas las categorías</option>
              {categoriasPresentes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)} className="input w-auto">
              <option value="todos">Todos los meses</option>
              {meses.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
              {sinFechaCount > 0 && <option value="sin_fecha">Sin fecha ({sinFechaCount})</option>}
            </select>
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar descripción…"
              className="input min-w-[160px] flex-1"
            />
          </div>
          {sinFechaCount > 0 && mesFiltro !== "sin_fecha" && (
            <div className="mx-[18px] mb-3 rounded-lg px-3 py-2 text-[12px]" style={{ background: "var(--warn-soft)", color: "var(--warn)" }}>
              {sinFechaCount} movimiento{sinFechaCount === 1 ? "" : "s"} sin fecha — no entra{sinFechaCount === 1 ? "" : "n"} en
              los rankings ni gráficos mensuales aunque sí en los totales.{" "}
              <button onClick={() => setMesFiltro("sin_fecha")} className="font-semibold underline">
                Ver y corregir
              </button>
            </div>
          )}
          <ScrollFade innerClassName="border-t border-line">
            <table className="zebra w-full text-[13px]">
              <thead>
                <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                  <Th>Tipo</Th>
                  <Th>Categoría</Th>
                  <Th>Descripción</Th>
                  <Th>Monto</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableRowsSkeleton cols={5} />
                ) : filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-0">
                      <EmptyState
                        variant="wallet"
                        title="Todavía no cargaste ningún movimiento"
                        subtitle="Registralo con el formulario de arriba — gasto, ahorro, inversión o sueño."
                      >
                        <button type="button" onClick={enfocarFormMovimiento} className="btn-primary mt-2">
                          + Cargar el primero
                        </button>
                      </EmptyState>
                    </td>
                  </tr>
                ) : (
                  <>
                    {gruposPorDia.grupos.map((g) => (
                      <FragmentDia key={g.fecha} g={g} setEditTarget={setEditTarget} handleDelete={handleDelete} />
                    ))}
                    {gruposPorDia.sinFecha.length > 0 && (
                      <>
                        <tr>
                          <td colSpan={5} className="border-t border-line bg-surface-2 px-[18px] py-1.5">
                            <span className="text-[12px] font-semibold" style={{ color: "var(--warn)" }}>
                              Sin fecha
                            </span>
                          </td>
                        </tr>
                        {gruposPorDia.sinFecha.map((f) => (
                          <FilaMovimiento key={f.id} f={f} setEditTarget={setEditTarget} handleDelete={handleDelete} />
                        ))}
                      </>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </ScrollFade>
        </div>

        <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
          <h3 className="mb-3.5 text-[15px] font-semibold">Gastos por categoría</h3>
          {gastosPorCategoria.length === 0 ? (
            <EmptyState variant="wallet" title="Todavía no cargaste gastos" />
          ) : (
            <div className="flex flex-col gap-2.5">
              {gastosPorCategoria.map((c) => (
                <div key={c.categoria}>
                  <div className="mb-1 flex items-center justify-between text-[13px]">
                    <span className="font-semibold">{c.categoria}</span>
                    <span className="num text-ink-soft">${fmtMoney(c.monto)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2">
                    <div
                      className="h-2 rounded-full"
                      style={{
                        width: `${Math.max(4, (c.monto / maxGastoCategoria) * 100)}%`,
                        background: "var(--danger)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </>
      )}

      <Modal open={!!editTarget} title="Editar movimiento" onClose={() => setEditTarget(null)}>
        {editTarget && (
          <form onSubmit={saveEdit} className="flex flex-col gap-3">
            <Field label="Tipo">
              <select
                value={editTarget.tipo}
                onChange={(e) => setEditTarget({ ...editTarget, tipo: e.target.value as Finanza["tipo"] })}
                className="input"
              >
                <option value="gasto">Gasto</option>
                <option value="ahorro">Ahorro</option>
                <option value="inversion">Inversión</option>
                <option value="sueno">Sueño</option>
              </select>
            </Field>
            <Field label="Fecha">
              <input
                type="date"
                required
                value={editTarget.fecha ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, fecha: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Categoría">
              <input
                list={editTarget.tipo === "sueno" ? "metas-titulos" : "categorias"}
                value={editTarget.categoria ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, categoria: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Descripción">
              <input
                required
                value={editTarget.descripcion}
                onChange={(e) => setEditTarget({ ...editTarget, descripcion: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Monto">
              <input
                type="number"
                step="0.01"
                required
                value={editTarget.monto}
                onChange={(e) => setEditTarget({ ...editTarget, monto: Number(e.target.value) })}
                className="input"
              />
            </Field>
            <div className="mt-2 flex justify-between">
              <button type="button" onClick={() => setEditTarget(null)} className="btn-ghost">
                Cancelar
              </button>
              <button type="submit" className="btn-primary">
                Guardar cambios
              </button>
            </div>
          </form>
        )}
      </Modal>

      <UndoToast label={toast} onUndo={undo} />
    </section>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">{children}</th>;
}

function Td({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <td className={`whitespace-nowrap px-3.5 py-2.5 align-middle ${className}`} style={style}>
      {children}
    </td>
  );
}

function FragmentDia({
  g,
  setEditTarget,
  handleDelete,
}: {
  g: { fecha: string; items: Finanza[]; totalDia: number; acumulado: number };
  setEditTarget: (f: Finanza) => void;
  handleDelete: (f: Finanza) => void;
}) {
  return (
    <>
      <tr>
        <td colSpan={5} className="border-t border-line bg-surface-2 px-[18px] py-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="text-[12px] font-semibold text-ink">{fmtDate(g.fecha)}</span>
            <span className="text-[11px] text-ink-faint">
              Ese día: ${fmtMoney(g.totalDia)} · Acumulado: ${fmtMoney(g.acumulado)}
            </span>
          </div>
        </td>
      </tr>
      {g.items.map((f) => (
        <FilaMovimiento key={f.id} f={f} setEditTarget={setEditTarget} handleDelete={handleDelete} />
      ))}
    </>
  );
}

function FilaMovimiento({
  f,
  setEditTarget,
  handleDelete,
}: {
  f: Finanza;
  setEditTarget: (f: Finanza) => void;
  handleDelete: (f: Finanza) => void;
}) {
  return (
    <tr className="border-t border-line hover:bg-surface-2">
      <Td>
        <TipoBadge tipo={f.tipo} />
      </Td>
      <Td className="text-ink-faint">{f.categoria || "—"}</Td>
      <Td className="font-semibold">{f.descripcion}</Td>
      <Td className="num font-semibold" style={{ color: TIPO_MONTO_COLOR[f.tipo] }}>
        ${fmtMoney(f.monto)}
      </Td>
      <Td>
        <div className="flex justify-end gap-1">
          <Tooltip label="Editar">
            <button onClick={() => setEditTarget(f)} className="icon-btn">
              <Pencil size={14} strokeWidth={2} />
            </button>
          </Tooltip>
          <Tooltip label="Eliminar">
            <button onClick={() => handleDelete(f)} className="icon-btn text-danger">
              <Trash2 size={14} strokeWidth={2} />
            </button>
          </Tooltip>
        </div>
      </Td>
    </tr>
  );
}
