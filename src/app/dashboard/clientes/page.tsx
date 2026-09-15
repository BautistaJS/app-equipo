"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Cliente } from "@/lib/database.types";
import { commissionForFondeo, currentMonthKey, fmtDate, fmtMoney, monthKey, monthLabel } from "@/lib/utils";
import { useUndoDelete } from "@/lib/use-undo-delete";
import KpiTile from "@/components/kpi-tile";
import Modal from "@/components/modal";
import UndoToast from "@/components/undo-toast";
import LoadingSpinner from "@/components/loading-spinner";
import { useToast } from "@/components/toast-provider";
import ActivityHeatmap from "@/components/activity-heatmap";
import ImportExcel from "./import-excel";

type EstadoFiltro = "todos" | "nuevo" | "calificado";

export default function ClientesPage() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [estado, setEstado] = useState<EstadoFiltro>("todos");
  const [mesFiltro, setMesFiltro] = useState("todos");
  const [busqueda, setBusqueda] = useState(searchParams.get("q") ?? "");
  const [orden, setOrden] = useState<"reciente" | "pendientes_primero" | "calificados_primero">("reciente");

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

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setUserId(user?.id ?? null);
    const { data } = await supabase.from("clientes").select("*").order("fecha", { ascending: false });
    setClientes(data ?? []);
    setSelected(new Set());
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !form.nombre.trim()) return;
    const comision =
      form.comision || (form.calificado ? String(commissionForFondeo(form.fondeo) ?? "") : "");
    await supabase.from("clientes").insert({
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
    });
    setForm({ nombre: "", telefono: "", email: "", fecha: "", fondeo: "", cuenta: "", comision: "", calificado: false });
    notify(`${form.nombre.trim()} se agregó a la cartera`);
    load();
  }

  function openQualify(c: Cliente) {
    setQualifyTarget(c);
    setQualifyMes(currentMonthKey());
    const auto = commissionForFondeo(c.fondeo);
    setQualifyComision(String(c.comision ?? auto ?? ""));
  }

  async function confirmQualify() {
    if (!qualifyTarget) return;
    await supabase
      .from("clientes")
      .update({
        calificado: true,
        mes_calificacion: qualifyMes,
        comision: qualifyComision ? Number(qualifyComision) : null,
      })
      .eq("id", qualifyTarget.id);
    const nombre = qualifyTarget.nombre;
    setQualifyTarget(null);
    notify(`${nombre} quedó calificado 🎉`);
    load();
  }

  async function unqualify(c: Cliente) {
    await supabase.from("clientes").update({ calificado: false, mes_calificacion: null }).eq("id", c.id);
    load();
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
    load();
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
      () => load(),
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
      () => load(),
    );
  }

  const meses = useMemo(
    () => Array.from(new Set(clientes.map((c) => monthKey(c.fecha)).filter(Boolean) as string[])).sort().reverse(),
    [clientes],
  );

  const filtrados = useMemo(() => {
    let rows = clientes.slice();
    if (estado === "nuevo") {
      rows = rows.filter((c) => !c.calificado);
    } else {
      if (estado === "calificado") rows = rows.filter((c) => c.calificado);
      if (mesFiltro !== "todos") rows = rows.filter((c) => monthKey(c.fecha) === mesFiltro);
    }
    if (busqueda.trim()) {
      const q = busqueda.trim().toLowerCase();
      rows = rows.filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          String(c.cuenta || "").toLowerCase().includes(q) ||
          String(c.email || "").toLowerCase().includes(q),
      );
    }
    if (orden === "pendientes_primero") {
      rows = rows.map((c, i) => ({ c, i })).sort((a, b) => Number(a.c.calificado) - Number(b.c.calificado) || a.i - b.i).map((x) => x.c);
    } else if (orden === "calificados_primero") {
      rows = rows.map((c, i) => ({ c, i })).sort((a, b) => Number(b.c.calificado) - Number(a.c.calificado) || a.i - b.i).map((x) => x.c);
    }
    return rows;
  }, [clientes, estado, mesFiltro, busqueda, orden]);

  function toggleSelectAll() {
    setSelected((prev) => {
      if (filtrados.every((c) => prev.has(c.id))) return new Set();
      return new Set(filtrados.map((c) => c.id));
    });
  }

  const mk = currentMonthKey();
  const nuevos = clientes.filter((c) => !c.calificado).length;
  const calificados = clientes.filter((c) => c.calificado).length;
  const tasa = clientes.length ? Math.round((calificados / clientes.length) * 100) : 0;
  const comisionMes = clientes
    .filter((c) => c.calificado && c.mes_calificacion === mk)
    .reduce((s, c) => s + Number(c.comision || 0), 0);

  return (
    <section className="animate-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold">Clientes</h2>
          <div className="mt-1 text-[13px] text-ink-soft">Pipeline de referidos: nuevos → calificados</div>
        </div>
        {userId && <ImportExcel userId={userId} onDone={load} />}
      </div>

      <form
        onSubmit={handleAdd}
        className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]"
      >
        <Field label="Nombre" className="col-span-2">
          <input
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
            className="h-4 w-4 accent-accent"
          />
          <label htmlFor="calificado" className="text-[12.5px] font-medium text-ink-soft">
            Ya calificó
          </label>
        </div>
        <div className="flex items-end justify-end">
          <button type="submit" className="btn-primary">
            Agregar cliente
          </button>
        </div>
      </form>

      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3">
        <KpiTile label="Total clientes" value={clientes.length} />
        <KpiTile label="Sin calificar" value={nuevos} />
        <KpiTile label="Calificados" value={calificados} />
        <KpiTile label="Tasa de calificación" value={tasa + "%"} />
        <KpiTile label="Comisión del mes" value={"US$" + fmtMoney(comisionMes)} delta={monthLabel(mk)} />
      </div>

      {clientes.length > 0 && (
        <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
          <h3 className="mb-3 text-[15px] font-semibold">Actividad — altas por día</h3>
          <ActivityHeatmap dates={clientes.map((c) => c.fecha)} />
        </div>
      )}

      <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex flex-wrap items-center gap-2.5 p-[18px] pb-3">
          <div className="flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
            {(["todos", "nuevo", "calificado"] as EstadoFiltro[]).map((v) => (
              <button
                key={v}
                onClick={() => setEstado(v)}
                className={`rounded-md px-3 py-1.5 text-[12.5px] font-semibold ${
                  estado === v ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
                }`}
              >
                {v === "todos" ? "Todos" : v === "nuevo" ? "Sin calificar" : "Calificados"}
              </button>
            ))}
          </div>
          <select
            value={mesFiltro}
            onChange={(e) => setMesFiltro(e.target.value)}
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
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar nombre o cuenta…"
            className="input min-w-[180px] flex-1"
          />
          {selected.size > 0 && (
            <button onClick={handleBulkDelete} className="btn-ghost text-danger">
              Eliminar {selected.size} seleccionado{selected.size === 1 ? "" : "s"}
            </button>
          )}
        </div>

        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                <Th>
                  <input
                    type="checkbox"
                    checked={filtrados.length > 0 && filtrados.every((c) => selected.has(c.id))}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 accent-accent"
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
                <Th>Mes calif.</Th>
                <Th>Estado</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11}>
                    <LoadingSpinner size={28} label="" />
                  </td>
                </tr>
              ) : filtrados.length === 0 && clientes.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-10 text-center">
                    <div className="mx-auto flex max-w-[320px] flex-col items-center gap-2">
                      <span className="text-[28px]">🌱</span>
                      <p className="font-semibold text-ink">Todavía no cargaste ningún cliente</p>
                      <p className="text-[12.5px] text-ink-faint">
                        Agregalo a mano con el formulario de arriba, o importalo desde un Excel.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : filtrados.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-ink-faint">
                    Sin clientes con estos filtros.
                  </td>
                </tr>
              ) : (
                filtrados.map((c) => (
                  <tr key={c.id} className="border-t border-line hover:bg-surface-2">
                    <Td>
                      <input
                        type="checkbox"
                        checked={selected.has(c.id)}
                        onChange={() => toggleSelected(c.id)}
                        className="h-4 w-4 accent-accent"
                      />
                    </Td>
                    <Td className="font-semibold">{c.nombre}</Td>
                    <Td>{c.telefono || "—"}</Td>
                    <Td>{c.email || "—"}</Td>
                    <Td>{fmtDate(c.fecha)}</Td>
                    <Td className="num">{c.fondeo ? "$" + c.fondeo : "—"}</Td>
                    <Td className="num">{c.cuenta || "—"}</Td>
                    <Td className="num">{c.comision ? "US$" + c.comision : "—"}</Td>
                    <Td className="text-ink-faint">{c.calificado ? monthLabel(c.mes_calificacion) : "—"}</Td>
                    <Td>
                      {c.calificado ? (
                        <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                          Calificado
                        </span>
                      ) : (
                        <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">
                          Nuevo
                        </span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setEditTarget(c)} className="icon-btn" title="Editar">
                          ✎
                        </button>
                        {c.calificado ? (
                          <button onClick={() => unqualify(c)} className="icon-btn" title="Marcar como nuevo">
                            ↺
                          </button>
                        ) : (
                          <button onClick={() => openQualify(c)} className="icon-btn" title="Marcar como calificado">
                            ✓
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(c)}
                          className="icon-btn text-danger"
                          title="Eliminar"
                        >
                          🗑
                        </button>
                      </div>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
                  <p className="mt-1 text-[11.5px] text-ink-faint">
                    Es el mes actual — la comisión cuenta normalmente para vos y para tu equipo.
                  </p>
                ) : (
                  <p className="mt-1 text-[11.5px]" style={{ color: "var(--warn)" }}>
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
              <button onClick={confirmQualify} className="btn-primary">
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
      <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th className="whitespace-nowrap px-3.5 py-2.5 text-left font-semibold">{children}</th>;
}

function Td({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`whitespace-nowrap px-3.5 py-2.5 align-middle ${className}`}>{children}</td>;
}
