"use client";

import { useRefreshEvent } from "@/lib/use-refresh-event";
import { vibrar } from "@/lib/haptics";
import { fireBills } from "@/lib/billetes";
import { playCalificado } from "@/lib/sound";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Cliente } from "@/lib/database.types";
import { commissionForFondeo, currentMonthKey, fmtDate, fmtMoney, monthKey, monthLabel, todayLocalISO } from "@/lib/utils";
import { Users, Pencil, RotateCcw, CheckCircle2, Trash2, PauseCircle, PlayCircle } from "lucide-react";
import { useUndoDelete } from "@/lib/use-undo-delete";
import KpiTile from "@/components/kpi-tile";
import KpiCarousel from "@/components/kpi-carousel";
import Modal from "@/components/modal";
import UndoToast from "@/components/undo-toast";
import { useToast } from "@/components/toast-provider";
import ActivityHeatmap from "@/components/activity-heatmap";
import ClienteComentarios from "@/components/cliente-comentarios";
import SectionIntro from "@/components/section-intro";
import EmptyState from "@/components/empty-state";
import { TableRowsSkeleton } from "@/components/skeleton";
import Tooltip from "@/components/tooltip";
import { enqueue, getQueue, removeFromQueue } from "@/lib/offline-queue";
import SectionCover from "@/components/section-cover";
import DensityToggle from "@/components/density-toggle";
import { celebrarClienteCalificado, celebrarClienteNuevo } from "@/lib/celebrations";
import { loadCache, saveCache } from "@/lib/local-cache";
import DrawCheck from "@/components/draw-check";
import SelloCalificado from "@/components/sello-calificado";
import ScrollFade from "@/components/scroll-fade";
import ImportExcel from "./import-excel";

type EstadoFiltro = "todos" | "nuevo" | "calificado";

const CLIENTES_CACHE_KEY = "clientes_list_v1";
type ClientesStats = { total: number; nuevos: number; calificados: number; comisionMes: number };
type ClientesCache = { clientes: Cliente[]; totalCount: number; stats: ClientesStats; fechas: (string | null)[] };

// Rangos de saldo que informa Exness.
const RANGOS_SALDO = ["", "US$0–10", "US$10–50", "US$50–250", "US$250–1.000", "US$1.000–5.000", "más de US$5.000"];

const PAGE_SIZE = 50;

export default function ClientesPage() {
  const supabase = createClient();
  useRefreshEvent(refreshAll);
  const searchParams = useSearchParams();
  const [cacheInicial] = useState<ClientesCache | null>(() =>
    searchParams.get("q") || searchParams.get("cliente") ? null : loadCache<ClientesCache>(CLIENTES_CACHE_KEY),
  );
  const [clientes, setClientes] = useState<Cliente[]>(() => cacheInicial?.clientes ?? []);
  // Lo que dice el último corte de Revolution de cada cuenta de la página (si la marcó como falsa).
  const [revo, setRevo] = useState<Record<string, { falsa: boolean; neto: number | null }>>({});
  // Saldo de cada cliente según Exness: solo informa en qué rango está (1 = US$0–10 … 6 = más de US$5.000).
  const [saldos, setSaldos] = useState<Record<string, number>>({});
  const [totalCount, setTotalCount] = useState(() => cacheInicial?.totalCount ?? 0);
  const [loading, setLoading] = useState(() => !cacheInicial);
  const [userId, setUserId] = useState<string | null>(null);
  const [meNombre, setMeNombre] = useState<string | null>(null);

  const [stats, setStats] = useState<ClientesStats>(() => cacheInicial?.stats ?? { total: 0, nuevos: 0, calificados: 0, comisionMes: 0 });
  const [fechas, setFechas] = useState<(string | null)[]>(() => cacheInicial?.fechas ?? []);

  const [vista, setVista] = useState<"tabla" | "pipeline">("tabla");
  const [estado, setEstado] = useState<EstadoFiltro>(searchParams.get("viejos") === "1" ? "nuevo" : "todos");
  const [soloViejos, setSoloViejos] = useState(searchParams.get("viejos") === "1");
  const [mesFiltro, setMesFiltro] = useState("todos");
  const [busquedaInput, setBusquedaInput] = useState(searchParams.get("q") ?? "");
  const [busqueda, setBusqueda] = useState(searchParams.get("q") ?? "");
  const [orden, setOrden] = useState<"reciente" | "pendientes_primero" | "calificados_primero">("reciente");
  const [page, setPage] = useState(1);
  const [queuedCount, setQueuedCount] = useState(0);
  const [justQualified, setJustQualified] = useState<string | null>(null);

  const [qualifyTarget, setQualifyTarget] = useState<Cliente | null>(null);
  const [qualifyMes, setQualifyMes] = useState(currentMonthKey());
  const [qualifyComision, setQualifyComision] = useState("");

  const [editTarget, setEditTarget] = useState<Cliente | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { toast, scheduleDelete, undo } = useUndoDelete();
  const notify = useToast();

  const [form, setForm] = useState({
    nombre: "",
    telefono: "",
    email: "",
    fecha: "",
    fondeo: "",
    cuenta: "",
    comision: "",
    calificado: false,
  });

  function buildFilteredQuery() {
    let query = supabase.from("clientes").select("*", { count: "exact" });
    if (estado === "nuevo") {
      query = query.eq("calificado", false);
    } else if (estado === "calificado") {
      query = query.eq("calificado", true);
      if (mesFiltro !== "todos") query = query.eq("mes_calificacion", mesFiltro);
    } else if (mesFiltro !== "todos") {
      const [fy, fm] = mesFiltro.split("-").map(Number);
      const start = `${mesFiltro}-01`;
      const end = new Date(fy, fm, 1).toISOString().slice(0, 10);
      query = query.gte("fecha", start).lt("fecha", end);
    }
    if (soloViejos) {
      const umbral = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      query = query.eq("inactivo", false).lt("fecha", umbral);
    }
    const q = busqueda.trim().replace(/[%,]/g, "");
    if (q) query = query.or(`nombre.ilike.%${q}%,cuenta.ilike.%${q}%,email.ilike.%${q}%`);

    if (orden === "pendientes_primero") {
      query = query.order("calificado", { ascending: true }).order("fecha", { ascending: false });
    } else if (orden === "calificados_primero") {
      query = query.order("calificado", { ascending: false }).order("fecha", { ascending: false });
    } else {
      query = query.order("fecha", { ascending: false });
    }
    return query;
  }

  function esVistaPorDefecto() {
    return estado === "todos" && mesFiltro === "todos" && busqueda.trim() === "" && orden === "reciente" && page === 1;
  }

  /** Si la vista es la que se ve al abrir la pantalla (sin filtros), guarda esta porción en la
   * caché local — así la próxima vez que se abra (con o sin conexión) parte de lo último visto. */
  function guardarCacheParcial(patch: Partial<ClientesCache>) {
    if (!esVistaPorDefecto()) return;
    const actual =
      loadCache<ClientesCache>(CLIENTES_CACHE_KEY) ??
      ({ clientes: [], totalCount: 0, stats: { total: 0, nuevos: 0, calificados: 0, comisionMes: 0 }, fechas: [] } as ClientesCache);
    saveCache(CLIENTES_CACHE_KEY, { ...actual, ...patch });
  }

  async function loadPage() {
    setLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const { data, count } = await buildFilteredQuery().range(from, from + PAGE_SIZE - 1);
    const rows = data ?? [];
    setClientes(rows);
    const cuentasPagina = rows.map((c) => c.cuenta?.trim()).filter(Boolean) as string[];
    if (cuentasPagina.length > 0) {
      supabase
        .from("revolution_cuentas")
        .select("cuenta, usuario_unico, neto_acumulado")
        .in("cuenta", cuentasPagina)
        .then(({ data: rv }) =>
          setRevo(Object.fromEntries((rv ?? []).map((r) => [r.cuenta, { falsa: /^falsa/i.test(r.usuario_unico ?? ""), neto: r.neto_acumulado == null ? null : Number(r.neto_acumulado) }]))),
        );
    }
    setTotalCount(count ?? 0);
    setSelected(new Set());
    setLoading(false);
    guardarCacheParcial({ clientes: rows, totalCount: count ?? 0 });
  }

  /** Liviano — solo la columna fecha, de todos los clientes, para el heatmap y el filtro de meses. */
  async function loadFechas() {
    const { data } = await supabase.from("clientes").select("fecha").not("fecha", "is", null);
    const rows = (data ?? []).map((r) => r.fecha);
    setFechas(rows);
    guardarCacheParcial({ fechas: rows });
  }

  async function loadStats() {
    const mk = currentMonthKey();
    const [{ count: total }, { count: nuevos }, { count: calificados }, { data: calificadosMes }] = await Promise.all([
      supabase.from("clientes").select("*", { count: "exact", head: true }),
      supabase.from("clientes").select("*", { count: "exact", head: true }).eq("calificado", false).eq("inactivo", false),
      supabase.from("clientes").select("*", { count: "exact", head: true }).eq("calificado", true),
      supabase.from("clientes").select("comision").eq("calificado", true).eq("mes_calificacion", mk),
    ]);
    const statsObj: ClientesStats = {
      total: total ?? 0,
      nuevos: nuevos ?? 0,
      calificados: calificados ?? 0,
      comisionMes: (calificadosMes ?? []).reduce((s, c) => s + Number(c.comision || 0), 0),
    };
    setStats(statsObj);
    guardarCacheParcial({ stats: statsObj });
  }

  async function refreshAll() {
    await Promise.all([loadPage(), loadFechas(), loadStats()]);
  }

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      setUserId(user?.id ?? null);
      if (user) {
        const { data } = await supabase.from("profiles").select("nombre").eq("id", user.id).maybeSingle();
        setMeNombre(data?.nombre ?? null);
      }
    });
    supabase.rpc("exness_mis_cuentas").then(({ data }) => {
      const m: Record<string, number> = {};
      for (const f of data ?? []) if (f.rango_saldo && !m[f.cliente_id]) m[f.cliente_id] = f.rango_saldo;
      setSaldos(m);
    });
    loadFechas();
    loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clienteParam = searchParams.get("cliente");
  useEffect(() => {
    if (!clienteParam) return;
    supabase
      .from("clientes")
      .select("nombre")
      .eq("id", clienteParam)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setEstado("todos");
        setMesFiltro("todos");
        setBusquedaInput(data.nombre);
        setBusqueda(data.nombre);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteParam]);

  useEffect(() => {
    const t = setTimeout(() => setBusqueda(busquedaInput), 350);
    return () => clearTimeout(t);
  }, [busquedaInput]);

  useEffect(() => {
    setPage(1);
  }, [estado, mesFiltro, busqueda, orden]);

  useEffect(() => {
    loadPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, estado, mesFiltro, busqueda, orden]);

  async function flushQueuedClientes() {
    const queue = getQueue("clientes");
    if (queue.length === 0) return;
    let syncedAny = false;
    for (const item of queue) {
      const { _localId, _queuedAt, ...payload } = item;
      void _queuedAt;
      const { error } = await supabase
        .from("clientes")
        .insert(payload as unknown as Partial<Cliente> & { owner_id: string; nombre: string });
      if (error) break; // seguimos sin conexión (u otro error) — probamos de nuevo más tarde
      removeFromQueue("clientes", _localId);
      syncedAny = true;
      const hoy = todayLocalISO();
      if (payload.fecha === hoy) {
        celebrarClienteNuevo(String(payload.nombre), meNombre ?? "Alguien del equipo");
      }
    }
    setQueuedCount(getQueue("clientes").length);
    if (syncedAny) {
      notify("Se sincronizaron los clientes que cargaste sin conexión");
      refreshAll();
    }
  }

  useEffect(() => {
    setQueuedCount(getQueue("clientes").length);
    flushQueuedClientes();
    window.addEventListener("online", flushQueuedClientes);
    return () => window.removeEventListener("online", flushQueuedClientes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !form.nombre.trim()) return;
    const comision =
      form.comision || (form.calificado ? String(commissionForFondeo(form.fondeo) ?? "") : "");
    const payload = {
      owner_id: userId,
      nombre: form.nombre.trim(),
      telefono: form.telefono.trim() || null,
      email: form.email.trim() || null,
      fecha: form.fecha || null,
      fondeo: form.fondeo.trim() || null,
      cuenta: form.cuenta.trim() || null,
      comision: comision ? Number(comision) : null,
      calificado: form.calificado,
      mes_calificacion: form.calificado ? currentMonthKey() : null,
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueue("clientes", payload);
      setQueuedCount(getQueue("clientes").length);
      setForm({ nombre: "", telefono: "", email: "", fecha: "", fondeo: "", cuenta: "", comision: "", calificado: false });
      notify(`${payload.nombre} se guardó en este dispositivo — se sube solo al volver la conexión`, "info");
      return;
    }

    const { error } = await supabase.from("clientes").insert(payload);
    if (error) {
      enqueue("clientes", payload);
      setQueuedCount(getQueue("clientes").length);
      setForm({ nombre: "", telefono: "", email: "", fecha: "", fondeo: "", cuenta: "", comision: "", calificado: false });
      notify(`${payload.nombre} se guardó en este dispositivo — se sube solo al volver la conexión`, "info");
      return;
    }
    setForm({ nombre: "", telefono: "", email: "", fecha: "", fondeo: "", cuenta: "", comision: "", calificado: false });
    notify(`${payload.nombre} se agregó a la cartera`);
    vibrar("exito");
    fireBills();
    const hoy = todayLocalISO();
    if (payload.calificado) {
      celebrarClienteCalificado(payload.nombre, meNombre ?? "Alguien del equipo");
    } else if (payload.fecha === hoy) {
      celebrarClienteNuevo(payload.nombre, meNombre ?? "Alguien del equipo");
    }
    refreshAll();
  }

  function openQualify(c: Cliente) {
    setQualifyTarget(c);
    setQualifyMes(currentMonthKey());
    const auto = commissionForFondeo(c.fondeo);
    setQualifyComision(String(c.comision ?? auto ?? ""));
  }

  function confirmQualify() {
    if (!qualifyTarget) return;
    const id = qualifyTarget.id;
    const nombre = qualifyTarget.nombre;
    const previo = qualifyTarget;
    const patch = {
      calificado: true,
      mes_calificacion: qualifyMes,
      comision: qualifyComision ? Number(qualifyComision) : null,
    };
    setClientes((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setQualifyTarget(null);
    setJustQualified(id);
    setTimeout(() => setJustQualified((cur) => (cur === id ? null : cur)), 1400);
    vibrar("exito");
    if (patch.mes_calificacion === currentMonthKey()) playCalificado();
    scheduleDelete(
      `${nombre} quedó calificado 🎉`,
      async () => {
        await supabase.from("clientes").update(patch).eq("id", id);
        // Un calificado de un mes anterior (que se pasó) es una corrección, no un logro de hoy:
        // no se festeja ni se avisa al equipo.
        if (patch.mes_calificacion === currentMonthKey()) {
          celebrarClienteCalificado(nombre, meNombre ?? "Alguien del equipo");
        }
        refreshAll();
      },
      () => {
        setClientes((prev) => prev.map((c) => (c.id === id ? previo : c)));
      },
    );
  }

  async function unqualify(c: Cliente) {
    await supabase.from("clientes").update({ calificado: false, mes_calificacion: null }).eq("id", c.id);
    refreshAll();
  }

  const swipe = useRef<{ id: string; x: number; y: number; tr: HTMLElement; dx: number; lock: boolean | null; pasado: boolean } | null>(null);
  const nombreRef = useRef<HTMLInputElement>(null);

  function enfocarFormCliente() {
    nombreRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    nombreRef.current?.focus();
  }

  function cambiarVista(v: "tabla" | "pipeline") {
    setVista(v);
    if (v === "pipeline" && estado !== "todos") {
      setEstado("todos");
      setSoloViejos(false);
    }
  }

  function swipeStart(e: React.TouchEvent) {
    const tr = (e.target as HTMLElement).closest("td[data-swipe]")?.closest<HTMLElement>("tr[data-cid]");
    if (!tr) return;
    tr.style.transition = "none";
    swipe.current = { id: tr.dataset.cid!, x: e.touches[0].clientX, y: e.touches[0].clientY, tr, dx: 0, lock: null, pasado: false };
  }

  function swipeMove(e: React.TouchEvent) {
    const s = swipe.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x;
    const dy = e.touches[0].clientY - s.y;
    if (s.lock === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.lock = Math.abs(dx) > Math.abs(dy);
    }
    if (!s.lock) {
      s.tr.style.transform = "";
      swipe.current = null;
      return;
    }
    s.dx = Math.max(-120, Math.min(120, dx));
    const fuerza = Math.min(38, Math.abs(s.dx) / 2.5);
    s.tr.style.transform = `translateX(${s.dx}px)`;
    s.tr.style.background = `color-mix(in srgb, var(${s.dx > 0 ? "--success" : "--warn"}) ${fuerza}%, var(--surface))`;
    const pasa = Math.abs(s.dx) >= 84;
    if (pasa && !s.pasado) vibrar("toque");
    s.pasado = pasa;
  }

  function swipeEnd() {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    s.tr.style.transition = "transform 0.2s ease, background 0.2s ease";
    s.tr.style.transform = "";
    s.tr.style.background = "";
    if (!s.pasado) return;
    const c = clientes.find((x) => x.id === s.id);
    if (!c) return;
    if (s.dx > 0) {
      if (c.calificado) notify(`${c.nombre} ya está calificado`, "info");
      else openQualify(c);
    } else {
      toggleInactivo(c);
    }
  }

  function toggleInactivo(c: Cliente) {
    const next = !c.inactivo;
    setClientes((prev) => prev.map((x) => (x.id === c.id ? { ...x, inactivo: next } : x)));
    vibrar("toque");
    scheduleDelete(
      next ? `${c.nombre} marcado como inactivo` : `${c.nombre} reactivado`,
      async () => {
        await supabase.from("clientes").update({ inactivo: next }).eq("id", c.id);
        refreshAll();
      },
      () => {
        setClientes((prev) => prev.map((x) => (x.id === c.id ? { ...x, inactivo: !next } : x)));
      },
    );
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    await supabase
      .from("clientes")
      .update({
        nombre: editTarget.nombre,
        telefono: editTarget.telefono,
        email: editTarget.email,
        fecha: editTarget.fecha,
        fondeo: editTarget.fondeo,
        cuenta: editTarget.cuenta,
        comision: editTarget.comision,
        mes_calificacion: editTarget.mes_calificacion,
      })
      .eq("id", editTarget.id);
    setEditTarget(null);
    notify("Cambios guardados");
    refreshAll();
  }

  function handleDelete(c: Cliente) {
    setClientes((prev) => prev.filter((x) => x.id !== c.id));
    setSelected((prev) => {
      if (!prev.has(c.id)) return prev;
      const next = new Set(prev);
      next.delete(c.id);
      return next;
    });
    scheduleDelete(
      `Eliminaste a ${c.nombre}`,
      async () => {
        await supabase.from("clientes").delete().eq("id", c.id);
      },
      () => refreshAll(),
    );
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleBulkDelete() {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setClientes((prev) => prev.filter((c) => !selected.has(c.id)));
    setSelected(new Set());
    scheduleDelete(
      `Eliminaste ${ids.length} cliente${ids.length === 1 ? "" : "s"}`,
      async () => {
        await supabase.from("clientes").delete().in("id", ids);
      },
      () => refreshAll(),
    );
  }

  const meses = useMemo(
    () => Array.from(new Set(fechas.map((f) => monthKey(f)).filter(Boolean) as string[])).sort().reverse(),
    [fechas],
  );

  function toggleSelectAll() {
    setSelected((prev) => {
      if (clientes.length > 0 && clientes.every((c) => prev.has(c.id))) return new Set();
      return new Set(clientes.map((c) => c.id));
    });
  }

  const mk = currentMonthKey();
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const tasa = stats.total ? Math.round((stats.calificados / stats.total) * 100) : 0;
  const hayFiltros = estado !== "todos" || mesFiltro !== "todos" || busqueda.trim() !== "" || soloViejos;

  function quitarFiltroViejos() {
    setSoloViejos(false);
    setEstado("todos");
  }

  return (
    <section className="animate-in theme-clientes">
      <SectionIntro
        id="clientes"
        title="Tu cartera de referidos"
        tips={[
          "Cargá un cliente a mano con el formulario, o importalos todos de un Excel.",
          "Marcalo como calificado cuando fondee — ahí se calcula la comisión.",
          "Podés dejar comentarios por cliente para coordinar con el equipo, y corregir el mes de calificación si se cargó mal.",
        ]}
      />
      <SectionCover
        Icon={Users}
        title="Clientes"
        subtitle="Pipeline de referidos: nuevos → calificados"
        actions={
          <div className="flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
            {(["tabla", "pipeline"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => cambiarVista(v)}
                className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${
                  vista === v ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
                }`}
              >
                {v === "tabla" ? "Tabla" : "Pipeline"}
              </button>
            ))}
          </div>
        }
      />

      {soloViejos && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-line bg-warn-soft px-4 py-2.5 text-[13px] text-warn">
          <span>⚠️ Mostrando solo clientes con más de 45 días sin calificar.</span>
          <button onClick={quitarFiltroViejos} className="flex-none font-semibold underline">
            Quitar filtro
          </button>
        </div>
      )}

      {queuedCount > 0 && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-line bg-warn-soft px-4 py-2.5 text-[13px] text-warn">
          <span>
            ⏳ {queuedCount} cliente{queuedCount === 1 ? "" : "s"} guardado{queuedCount === 1 ? "" : "s"} en este
            dispositivo, pendiente{queuedCount === 1 ? "" : "s"} de subir en cuanto vuelva la conexión.
          </span>
          <button onClick={flushQueuedClientes} className="flex-none font-semibold underline">
            Reintentar ahora
          </button>
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]"
      >
        <Field label="Nombre" className="col-span-2">
          <input
            ref={nombreRef}
            required
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            className="input"
            placeholder="Nombre y apellido"
          />
        </Field>
        <Field label="Teléfono">
          <input
            value={form.telefono}
            onChange={(e) => setForm({ ...form, telefono: e.target.value })}
            className="input"
          />
        </Field>
        <Field label="Email">
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="input"
            placeholder="cliente@mail.com"
          />
        </Field>
        <Field label="Fecha inicio">
          <input
            type="date"
            value={form.fecha}
            onChange={(e) => setForm({ ...form, fecha: e.target.value })}
            className="input"
          />
        </Field>
        <Field label="Fondeo (USD)">
          <input
            value={form.fondeo}
            onChange={(e) => setForm({ ...form, fondeo: e.target.value })}
            className="input"
            placeholder="300"
          />
        </Field>
        <Field label="N° de cuenta">
          <input
            value={form.cuenta}
            onChange={(e) => setForm({ ...form, cuenta: e.target.value })}
            className="input"
          />
        </Field>
        <div className="flex items-end gap-2 pb-0.5">
          <input
            id="calificado"
            type="checkbox"
            checked={form.calificado}
            onChange={(e) => setForm({ ...form, calificado: e.target.checked })}
            className="checkbox"
          />
          <label htmlFor="calificado" className="text-[13px] font-medium text-ink-soft">
            Ya calificó
          </label>
        </div>
        <div className="flex items-end justify-end">
          <button type="submit" className="btn-primary">
            Agregar cliente
          </button>
        </div>
      </form>

      <KpiCarousel className="mb-5">
        <KpiTile label="Total clientes" value={stats.total} />
        <KpiTile label="Sin calificar" value={stats.nuevos} />
        <KpiTile label="Calificados" value={stats.calificados} />
        <KpiTile label="Tasa de calificación" value={tasa + "%"} />
        <KpiTile label="Comisión del mes" value={"US$" + fmtMoney(stats.comisionMes)} delta={monthLabel(mk)} destacada />
      </KpiCarousel>

      {fechas.length > 0 && (
        <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
          <h3 className="mb-3 text-[15px] font-semibold">Actividad — altas por día</h3>
          <ActivityHeatmap dates={fechas} />
        </div>
      )}

      <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex flex-wrap items-center gap-2.5 p-[18px] pb-3">
          {vista === "tabla" && (
            <div className="flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
              {(["todos", "nuevo", "calificado"] as EstadoFiltro[]).map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    setEstado(v);
                    setSoloViejos(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${
                    estado === v ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
                  }`}
                >
                  {v === "todos" ? "Todos" : v === "nuevo" ? "Sin calificar" : "Calificados"}
                </button>
              ))}
            </div>
          )}
          <select
            value={mesFiltro}
            onChange={(e) => {
              setMesFiltro(e.target.value);
              setSoloViejos(false);
            }}
            disabled={estado === "nuevo"}
            title={estado === "nuevo" ? "Sin calificar se muestra siempre para todos los meses" : ""}
            className="input w-auto disabled:opacity-45"
          >
            <option value="todos">Todos los meses</option>
            {meses.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <select
            value={orden}
            onChange={(e) => setOrden(e.target.value as typeof orden)}
            className="input w-auto"
          >
            <option value="reciente">Más recientes primero</option>
            <option value="pendientes_primero">Sin calificar arriba</option>
            <option value="calificados_primero">Calificados arriba</option>
          </select>
          <input
            value={busquedaInput}
            onChange={(e) => {
              setBusquedaInput(e.target.value);
              setSoloViejos(false);
            }}
            placeholder="Buscar nombre, cuenta o email…"
            className="input min-w-[180px] flex-1"
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <DensityToggle />
            {userId && <ImportExcel userId={userId} onDone={refreshAll} />}
          </div>
          {selected.size > 0 && (
            <button onClick={handleBulkDelete} className="btn-ghost text-danger">
              Eliminar {selected.size} seleccionado{selected.size === 1 ? "" : "s"}
            </button>
          )}
        </div>

        {vista === "pipeline" ? (
          <ClientesKanban
            clientes={clientes}
            loading={loading}
            openQualify={openQualify}
            unqualify={unqualify}
            toggleInactivo={toggleInactivo}
            setEditTarget={setEditTarget}
            justQualified={justQualified}
          />
        ) : (
          <>
        <p className="border-t border-line px-4 py-2 text-[12px] text-ink-faint md:hidden">
          Deslizá un nombre a la derecha para calificar, o a la izquierda para pasarlo a inactivo.
        </p>
        <ScrollFade innerClassName="border-t border-line">
          <table className="zebra w-full text-[13px]">
            <thead>
              <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                <Th>
                  <input
                    type="checkbox"
                    checked={clientes.length > 0 && clientes.every((c) => selected.has(c.id))}
                    onChange={toggleSelectAll}
                    className="checkbox"
                    title="Seleccionar todos"
                  />
                </Th>
                <Th>Nombre</Th>
                <Th>Teléfono</Th>
                <Th>Email</Th>
                <Th>Fecha</Th>
                <Th>Fondeo</Th>
                <Th>Cuenta</Th>
                <Th>Comisión</Th>
                <Th>Últ. op. Exness</Th>
                <Th>Mes calif.</Th>
                <Th>Estado</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody
              onTouchStart={swipeStart}
              onTouchMove={swipeMove}
              onTouchEnd={swipeEnd}
              onTouchCancel={swipeEnd}
            >
              {loading ? (
                <TableRowsSkeleton cols={11} />
              ) : clientes.length === 0 && !hayFiltros && stats.total === 0 ? (
                <tr>
                  <td colSpan={12} className="p-0">
                    <EmptyState
                      variant="sprout"
                      title="Todavía no cargaste ningún cliente"
                      subtitle="Agregalo a mano con el formulario de arriba, o importalo desde un Excel."
                    >
                      <button type="button" onClick={enfocarFormCliente} className="btn-primary mt-2">
                        + Agregar el primero
                      </button>
                    </EmptyState>
                  </td>
                </tr>
              ) : clientes.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-8 text-center text-ink-faint">
                    Sin clientes con estos filtros.
                  </td>
                </tr>
              ) : (
                clientes.map((c) => (
                  <tr
                    key={c.id}
                    data-cid={c.id}
                    className={`separador-degrade hover:bg-surface-2 ${selected.has(c.id) ? "fila-seleccionada" : ""}`}
                  >
                    <Td>
                      <input
                        type="checkbox"
                        checked={selected.has(c.id)}
                        onChange={() => toggleSelected(c.id)}
                        className="checkbox"
                      />
                    </Td>
                    <Td swipe className="font-semibold">
                      {c.nombre}
                      {revo[c.cuenta?.trim() ?? ""]?.falsa && (
                        <span className="ml-2 rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-bold uppercase text-danger" title="Revolution la marcó como falsa o no única: no se paga">
                          Falsa
                        </span>
                      )}
                      {(saldos[c.id] || revo[c.cuenta?.trim() ?? ""]?.neto != null) && (
                        <div className="mt-0.5 text-[11px] font-normal text-ink-faint">
                          {saldos[c.id] ? `Saldo ${RANGOS_SALDO[saldos[c.id]]}` : ""}
                          {saldos[c.id] && revo[c.cuenta?.trim() ?? ""]?.neto != null ? " · " : ""}
                          {revo[c.cuenta?.trim() ?? ""]?.neto != null ? `neto US$${Math.round(revo[c.cuenta!.trim()].neto!).toLocaleString("es-AR")}` : ""}
                        </div>
                      )}
                    </Td>
                    <Td>{c.telefono || "—"}</Td>
                    <Td>{c.email || "—"}</Td>
                    <Td>{fmtDate(c.fecha)}</Td>
                    <Td className="num">{c.fondeo ? "$" + c.fondeo : "—"}</Td>
                    <Td className="num">{c.cuenta || "—"}</Td>
                    <Td className="num">{c.comision ? "US$" + c.comision : "—"}</Td>
                    <Td className="text-ink-faint">
                      {c.exness_ultima_operacion ? fmtDate(c.exness_ultima_operacion) : "—"}
                    </Td>
                    <Td className="text-ink-faint">{c.calificado ? monthLabel(c.mes_calificacion) : "—"}</Td>
                    <Td className="relative">
                      {justQualified === c.id && <SelloCalificado />}
                      {c.calificado ? (
                        <span className="flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                          {justQualified === c.id && <DrawCheck size={12} />}
                          Calificado
                        </span>
                      ) : c.inactivo ? (
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink-faint">
                          Inactivo
                        </span>
                      ) : (
                        <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                          Nuevo
                        </span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Tooltip label="Editar">
                          <button onClick={() => setEditTarget(c)} className="icon-btn">
                            <Pencil size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                        {c.calificado ? (
                          <Tooltip label="Marcar como nuevo">
                            <button onClick={() => unqualify(c)} className="icon-btn">
                              <RotateCcw size={14} strokeWidth={2} />
                            </button>
                          </Tooltip>
                        ) : (
                          <>
                            <Tooltip label="Marcar como calificado">
                              <button onClick={() => openQualify(c)} className="icon-btn">
                                <CheckCircle2 size={14} strokeWidth={2} />
                              </button>
                            </Tooltip>
                            <Tooltip label={c.inactivo ? "Reactivar" : "Marcar como inactivo — no dispara avisos"}>
                              <button onClick={() => toggleInactivo(c)} className="icon-btn">
                                {c.inactivo ? (
                                  <PlayCircle size={14} strokeWidth={2} />
                                ) : (
                                  <PauseCircle size={14} strokeWidth={2} />
                                )}
                              </button>
                            </Tooltip>
                          </>
                        )}
                        <Tooltip label="Eliminar">
                          <button onClick={() => handleDelete(c)} className="icon-btn text-danger">
                            <Trash2 size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                      </div>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </ScrollFade>
          </>
        )}

        {totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-[18px] py-3 text-[13px] text-ink-soft">
            <span>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, totalCount)} de {totalCount}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn-ghost disabled:opacity-40"
              >
                ← Anterior
              </button>
              <span className="text-ink-faint">
                Página {page} de {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="btn-ghost disabled:opacity-40"
              >
                Siguiente →
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal open={!!qualifyTarget} title="Marcar como calificado" onClose={() => setQualifyTarget(null)}>
        {qualifyTarget && (
          <>
            <p className="mb-4 text-[13px] text-ink-soft">
              {qualifyTarget.nombre}
              {qualifyTarget.fondeo ? ` · Fondeo $${qualifyTarget.fondeo}` : ""}
            </p>
            <div className="flex flex-col gap-3">
              <Field label="Mes de calificación">
                <input
                  type="month"
                  value={qualifyMes}
                  max={currentMonthKey()}
                  onChange={(e) => setQualifyMes(e.target.value || currentMonthKey())}
                  className="input"
                />
                {qualifyMes === currentMonthKey() ? (
                  <p className="mt-1 text-[12px] text-ink-faint">
                    Es el mes actual — la comisión cuenta normalmente para vos y para tu equipo.
                  </p>
                ) : (
                  <p className="mt-1 text-[12px]" style={{ color: "var(--warn)" }}>
                    Calificó en un mes anterior: queda marcado como calificado (ya no cuenta como
                    pendiente), pero esa comisión no se acredita a nadie — solo se acreditan
                    calificaciones del mes en curso.
                  </p>
                )}
              </Field>
              <Field label="Comisión (USD)">
                <input
                  type="number"
                  value={qualifyComision}
                  onChange={(e) => setQualifyComision(e.target.value)}
                  className="input"
                />
              </Field>
            </div>
            <div className="mt-5 flex justify-between">
              <button onClick={() => setQualifyTarget(null)} className="btn-ghost">
                Cancelar
              </button>
              <button onClick={confirmQualify} data-feedback className="btn-primary">
                Confirmar
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!editTarget} title="Editar cliente" onClose={() => setEditTarget(null)}>
        {editTarget && (
          <form onSubmit={saveEdit} className="flex flex-col gap-3">
            <Field label="Nombre">
              <input
                required
                value={editTarget.nombre}
                onChange={(e) => setEditTarget({ ...editTarget, nombre: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Teléfono">
              <input
                value={editTarget.telefono ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, telefono: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={editTarget.email ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, email: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Fecha inicio">
              <input
                type="date"
                value={editTarget.fecha ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, fecha: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Fondeo (USD)">
              <input
                value={editTarget.fondeo ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, fondeo: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="N° de cuenta">
              <input
                value={editTarget.cuenta ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, cuenta: e.target.value })}
                className="input"
              />
            </Field>
            <Field label="Comisión (USD)">
              <input
                type="number"
                value={editTarget.comision ?? ""}
                onChange={(e) => setEditTarget({ ...editTarget, comision: Number(e.target.value) })}
                className="input"
              />
            </Field>
            {editTarget.calificado && (
              <Field label="Mes de calificación">
                <input
                  type="month"
                  value={editTarget.mes_calificacion ?? ""}
                  max={currentMonthKey()}
                  onChange={(e) => setEditTarget({ ...editTarget, mes_calificacion: e.target.value || null })}
                  className="input"
                />
                <p className="mt-1 text-[12px] text-ink-faint">
                  Corregí esto solo si se cargó mal — cambia en qué mes se contó la comisión.
                </p>
              </Field>
            )}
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
        {editTarget && (
          <div className="mt-4 border-t border-line pt-3.5">
            <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
              Comentarios del equipo
            </label>
            <ClienteComentarios clienteId={editTarget.id} userId={userId} />
          </div>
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

function Td({ children, className = "", swipe }: { children: React.ReactNode; className?: string; swipe?: boolean }) {
  return (
    <td data-swipe={swipe || undefined} className={`whitespace-nowrap px-3.5 py-2.5 align-middle ${className}`}>
      {children}
    </td>
  );
}

/** Pipeline visual de la cartera: Nuevo → Inactivo → Calificado, como un tablero
 * de Pipedrive/HubSpot — mismas acciones que la tabla, solo que agrupadas por estado. */
function ClientesKanban({
  clientes,
  loading,
  openQualify,
  unqualify,
  toggleInactivo,
  setEditTarget,
  justQualified,
}: {
  clientes: Cliente[];
  loading: boolean;
  openQualify: (c: Cliente) => void;
  unqualify: (c: Cliente) => void;
  toggleInactivo: (c: Cliente) => void;
  setEditTarget: (c: Cliente) => void;
  justQualified: string | null;
}) {
  if (loading) {
    return <div className="border-t border-line p-[18px] text-center text-[13px] text-ink-faint">Cargando…</div>;
  }

  const columnas: { key: string; titulo: string; badge: string; items: Cliente[] }[] = [
    { key: "nuevo", titulo: "Nuevo", badge: "bg-warn-soft text-warn", items: clientes.filter((c) => !c.calificado && !c.inactivo) },
    { key: "inactivo", titulo: "Inactivo", badge: "bg-surface-2 text-ink-faint", items: clientes.filter((c) => !c.calificado && c.inactivo) },
    { key: "calificado", titulo: "Calificado", badge: "bg-success-soft text-success", items: clientes.filter((c) => c.calificado) },
  ];

  if (clientes.length === 0) {
    return (
      <div className="border-t border-line">
        <EmptyState variant="sprout" title="Sin clientes con estos filtros" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 border-t border-line p-[18px] sm:grid-cols-3">
      {columnas.map((col) => (
        <div key={col.key} className="flex flex-col gap-2 rounded-lg bg-surface-2 p-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">{col.titulo}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${col.badge}`}>{col.items.length}</span>
          </div>
          <div className="flex flex-col gap-2">
            {col.items.length === 0 ? (
              <p className="px-1 py-2 text-center text-[12px] text-ink-faint">Vacío</p>
            ) : (
              col.items.map((c) => (
                <div key={c.id} className="relative rounded-lg border border-line bg-surface p-2.5 shadow-[var(--shadow)]">
                  {justQualified === c.id && <SelloCalificado />}
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 truncate text-[13px] font-semibold">{c.nombre}</span>
                    <Tooltip label="Editar">
                      <button onClick={() => setEditTarget(c)} className="icon-btn flex-none">
                        <Pencil size={13} strokeWidth={2} />
                      </button>
                    </Tooltip>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-faint">
                    {fmtDate(c.fecha)}
                    {c.fondeo ? ` · $${c.fondeo}` : ""}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    {col.key === "calificado" ? (
                      <Tooltip label="Marcar como nuevo">
                        <button onClick={() => unqualify(c)} className="icon-btn">
                          <RotateCcw size={13} strokeWidth={2} />
                        </button>
                      </Tooltip>
                    ) : (
                      <>
                        <Tooltip label="Marcar como calificado">
                          <button onClick={() => openQualify(c)} className="icon-btn">
                            <CheckCircle2 size={13} strokeWidth={2} />
                          </button>
                        </Tooltip>
                        <Tooltip label={c.inactivo ? "Reactivar" : "Marcar como inactivo"}>
                          <button onClick={() => toggleInactivo(c)} className="icon-btn">
                            {c.inactivo ? <PlayCircle size={13} strokeWidth={2} /> : <PauseCircle size={13} strokeWidth={2} />}
                          </button>
                        </Tooltip>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
