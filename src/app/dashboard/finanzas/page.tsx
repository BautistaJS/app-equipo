"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Finanza } from "@/lib/database.types";
import { CATEGORIAS_GASTO, fmtDate, fmtMoney, monthKey, monthLabel } from "@/lib/utils";
import KpiTile from "@/components/kpi-tile";

const TIPO_LABEL: Record<string, string> = {
  gasto: "Gasto",
  ahorro: "Ahorro",
  inversion: "Inversión",
  sueno: "Sueño",
};

export default function FinanzasPage() {
  const supabase = createClient();
  const [finanzas, setFinanzas] = useState<Finanza[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  const [tipoFiltro, setTipoFiltro] = useState("todos");
  const [mesFiltro, setMesFiltro] = useState("todos");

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

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setUserId(user?.id ?? null);
    const { data } = await supabase.from("finanzas").select("*").order("fecha", { ascending: false });
    setFinanzas(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    load();
  }

  async function handleDelete(id: string) {
    await supabase.from("finanzas").delete().eq("id", id);
    load();
  }

  const meses = useMemo(
    () => Array.from(new Set(finanzas.map((f) => monthKey(f.fecha)).filter(Boolean) as string[])).sort().reverse(),
    [finanzas],
  );

  const filtrados = useMemo(() => {
    let rows = finanzas.slice();
    if (tipoFiltro !== "todos") rows = rows.filter((f) => f.tipo === tipoFiltro);
    if (mesFiltro !== "todos") rows = rows.filter((f) => monthKey(f.fecha) === mesFiltro);
    return rows;
  }, [finanzas, tipoFiltro, mesFiltro]);

  const totalPorTipo = (tipo: string) =>
    finanzas.filter((f) => f.tipo === tipo).reduce((s, f) => s + Number(f.monto || 0), 0);

  return (
    <section>
      <div className="mb-6">
        <h2 className="font-display text-[26px] font-semibold">Finanzas</h2>
        <div className="mt-1 text-[13px] text-ink-soft">Gastos, ahorros, inversiones y sueños</div>
      </div>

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
            list="categorias"
            value={form.categoria}
            onChange={(e) => setForm({ ...form, categoria: e.target.value })}
            className="input"
            placeholder="Ej: Verdulería…"
          />
          <datalist id="categorias">
            {CATEGORIAS_GASTO.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Descripción" className="col-span-2">
          <input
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

      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3">
        <KpiTile label="Total gastos" value={"$" + fmtMoney(totalPorTipo("gasto"))} />
        <KpiTile label="Total ahorros" value={"$" + fmtMoney(totalPorTipo("ahorro"))} />
        <KpiTile label="Total inversión" value={"$" + fmtMoney(totalPorTipo("inversion"))} />
        <KpiTile label="Total sueños" value={"$" + fmtMoney(totalPorTipo("sueno"))} />
      </div>

      <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="flex flex-wrap items-center gap-2.5 p-[18px] pb-3">
          <select value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)} className="input w-auto">
            <option value="todos">Todos los tipos</option>
            <option value="gasto">Gastos</option>
            <option value="ahorro">Ahorros</option>
            <option value="inversion">Inversión</option>
            <option value="sueno">Sueños</option>
          </select>
          <select value={mesFiltro} onChange={(e) => setMesFiltro(e.target.value)} className="input w-auto">
            <option value="todos">Todos los meses</option>
            {meses.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                <Th>Fecha</Th>
                <Th>Tipo</Th>
                <Th>Categoría</Th>
                <Th>Descripción</Th>
                <Th>Monto</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-ink-faint">
                    Cargando…
                  </td>
                </tr>
              ) : filtrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-ink-faint">
                    Sin movimientos con estos filtros.
                  </td>
                </tr>
              ) : (
                filtrados.map((f) => (
                  <tr key={f.id} className="border-t border-line hover:bg-surface-2">
                    <Td>{fmtDate(f.fecha)}</Td>
                    <Td>{TIPO_LABEL[f.tipo] ?? f.tipo}</Td>
                    <Td className="text-ink-faint">{f.categoria || "—"}</Td>
                    <Td className="font-semibold">{f.descripcion}</Td>
                    <Td className="num">${fmtMoney(f.monto)}</Td>
                    <Td>
                      <button
                        onClick={() => handleDelete(f.id)}
                        className="icon-btn text-danger"
                        title="Eliminar"
                      >
                        🗑
                      </button>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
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
