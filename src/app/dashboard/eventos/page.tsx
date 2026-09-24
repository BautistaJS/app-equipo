"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Evento, EventoEntrada, EventoTotal, Profile } from "@/lib/database.types";
import { fmtDateTime, fmtMoney } from "@/lib/utils";
import { PageSkeleton } from "@/components/skeleton";
import SectionIntro from "@/components/section-intro";
import SectionCover from "@/components/section-cover";
import EmptyState from "@/components/empty-state";
import ProgressBar from "@/components/progress-bar";
import Tooltip from "@/components/tooltip";
import { useToast } from "@/components/toast-provider";
import { Ticket, Trash2, Pencil, MapPin } from "lucide-react";

const eventoVacio = { titulo: "", descripcion: "", lugar: "", fecha: "", hora: "", precio: "", meta: "" };
const entradaVacia = { comprador_nombre: "", telefono: "", email: "", cantidad: "1", pagado: false, notas: "" };

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}

function waLink(tel: string) {
  const d = tel.replace(/\D/g, "");
  return d ? `https://wa.me/${d}` : null;
}

export default function EventosPage() {
  const supabase = createClient();
  const notify = useToast();
  const [me, setMe] = useState<Profile | null>(null);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [entradas, setEntradas] = useState<EventoEntrada[]>([]);
  const [totales, setTotales] = useState<Record<string, EventoTotal>>({});
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [eventoForm, setEventoForm] = useState(eventoVacio);
  const [guardandoEvento, setGuardandoEvento] = useState(false);

  const [abiertoId, setAbiertoId] = useState<string | null>(null);
  const [entradaForm, setEntradaForm] = useState(entradaVacia);
  const [guardandoEntrada, setGuardandoEntrada] = useState(false);
  const [verTodas, setVerTodas] = useState(false);

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: profile }, { data: evs }, { data: ents }, { data: tots }, { data: profs }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("eventos").select("*").order("fecha_hora", { ascending: true }),
      supabase.from("evento_entradas").select("*").order("created_at", { ascending: false }),
      supabase.rpc("eventos_totales"),
      supabase.from("profiles").select("id, nombre"),
    ]);
    setMe(profile ?? null);
    setEventos(evs ?? []);
    setEntradas(ents ?? []);
    setTotales(Object.fromEntries((tots ?? []).map((t) => [t.evento_id, t])));
    setNombres(Object.fromEntries((profs ?? []).map((p) => [p.id, p.nombre])));
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ahora = new Date().getTime();
  const proximos = useMemo(() => eventos.filter((e) => new Date(e.fecha_hora).getTime() >= ahora - 6 * 3600 * 1000), [eventos, ahora]);
  const pasados = useMemo(() => eventos.filter((e) => !proximos.includes(e)).reverse(), [eventos, proximos]);

  function abrirNuevo() {
    setEventoForm(eventoVacio);
    setEditandoId(null);
    setCreando(true);
  }

  function abrirEditar(ev: Evento) {
    const d = new Date(ev.fecha_hora);
    const p = (n: number) => String(n).padStart(2, "0");
    setEventoForm({
      titulo: ev.titulo,
      descripcion: ev.descripcion ?? "",
      lugar: ev.lugar ?? "",
      fecha: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
      hora: `${p(d.getHours())}:${p(d.getMinutes())}`,
      precio: ev.precio != null ? String(ev.precio) : "",
      meta: ev.meta_entradas != null ? String(ev.meta_entradas) : "",
    });
    setEditandoId(ev.id);
    setCreando(true);
  }

  async function guardarEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!me || !eventoForm.titulo.trim() || !eventoForm.fecha || !eventoForm.hora) return;
    setGuardandoEvento(true);
    const payload = {
      titulo: eventoForm.titulo.trim(),
      descripcion: eventoForm.descripcion.trim() || null,
      lugar: eventoForm.lugar.trim() || null,
      fecha_hora: new Date(`${eventoForm.fecha}T${eventoForm.hora}`).toISOString(),
      precio: eventoForm.precio ? Number(eventoForm.precio) : null,
      meta_entradas: eventoForm.meta ? Number(eventoForm.meta) : null,
    };
    const { error } = editandoId
      ? await supabase.from("eventos").update(payload).eq("id", editandoId)
      : await supabase.from("eventos").insert({ ...payload, created_by: me.id });
    setGuardandoEvento(false);
    if (error) {
      notify("No pudimos guardar el evento. Probá de nuevo.", "error");
      return;
    }
    notify(editandoId ? "Evento actualizado" : "Evento creado 🎟️");
    setCreando(false);
    setEditandoId(null);
    load();
  }

  async function borrarEvento(ev: Evento) {
    if (!confirm(`¿Borrar "${ev.titulo}"? Se borran también todas las entradas anotadas.`)) return;
    const { error } = await supabase.from("eventos").delete().eq("id", ev.id);
    if (error) {
      notify("No pudimos borrar el evento.", "error");
      return;
    }
    notify("Evento borrado");
    load();
  }

  async function anotarEntrada(e: React.FormEvent, eventoId: string) {
    e.preventDefault();
    if (!me || !entradaForm.comprador_nombre.trim() || Number(entradaForm.cantidad) < 1) return;
    setGuardandoEntrada(true);
    const { error } = await supabase.from("evento_entradas").insert({
      evento_id: eventoId,
      owner_id: me.id,
      comprador_nombre: entradaForm.comprador_nombre.trim(),
      telefono: entradaForm.telefono.trim() || null,
      email: entradaForm.email.trim() || null,
      cantidad: Number(entradaForm.cantidad),
      pagado: entradaForm.pagado,
      notas: entradaForm.notas.trim() || null,
    });
    setGuardandoEntrada(false);
    if (error) {
      notify("No pudimos anotar la entrada. Probá de nuevo.", "error");
      return;
    }
    notify("Entrada anotada 🎟️");
    setEntradaForm(entradaVacia);
    load();
  }

  async function togglePagado(en: EventoEntrada) {
    setEntradas((prev) => prev.map((x) => (x.id === en.id ? { ...x, pagado: !en.pagado } : x)));
    await supabase.from("evento_entradas").update({ pagado: !en.pagado }).eq("id", en.id);
  }

  async function borrarEntrada(en: EventoEntrada) {
    if (!confirm(`¿Borrar la entrada de ${en.comprador_nombre}?`)) return;
    setEntradas((prev) => prev.filter((x) => x.id !== en.id));
    await supabase.from("evento_entradas").delete().eq("id", en.id);
    load();
  }

  function renderEvento(ev: Evento, pasado = false) {
    const total = totales[ev.id]?.entradas ?? 0;
    const suyas = entradas.filter((x) => x.evento_id === ev.id && x.owner_id === me?.id);
    const misEntradas = suyas.reduce((s, x) => s + x.cantidad, 0);
    const deEvento = entradas.filter((x) => x.evento_id === ev.id);
    const lista = me?.is_admin && verTodas ? deEvento : suyas;
    const pct = ev.meta_entradas ? Math.min(100, Math.round((total / ev.meta_entradas) * 100)) : 0;
    const abierto = abiertoId === ev.id;

    return (
      <div key={ev.id} className={`rounded-xl border border-line bg-surface shadow-[var(--shadow)] ${pasado ? "opacity-70" : ""}`}>
        <div className="p-[18px]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold">{ev.titulo}</h3>
              <div className="mt-0.5 text-[12px] text-ink-soft">
                {fmtDateTime(ev.fecha_hora)}
                {ev.precio != null && <> · Entrada ${fmtMoney(ev.precio)}</>}
              </div>
              {ev.lugar && (
                <div className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-faint">
                  <MapPin size={12} strokeWidth={2} /> {ev.lugar}
                </div>
              )}
            </div>
            {me?.is_admin && (
              <div className="flex flex-none gap-1">
                <Tooltip label="Editar">
                  <button onClick={() => abrirEditar(ev)} className="icon-btn">
                    <Pencil size={14} strokeWidth={2} />
                  </button>
                </Tooltip>
                <Tooltip label="Borrar">
                  <button onClick={() => borrarEvento(ev)} className="icon-btn text-danger">
                    <Trash2 size={14} strokeWidth={2} />
                  </button>
                </Tooltip>
              </div>
            )}
          </div>
          {ev.descripcion && <p className="mt-2 text-[13px] text-ink-soft">{ev.descripcion}</p>}

          <div className="mt-3.5">
            {ev.meta_entradas ? <ProgressBar pct={pct} /> : null}
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <span className="num font-semibold">
                {total}
                {ev.meta_entradas ? ` / ${ev.meta_entradas}` : ""} entradas del equipo
              </span>
              <span className="text-accent">Vos: {misEntradas}</span>
            </div>
          </div>

          <button onClick={() => setAbiertoId(abierto ? null : ev.id)} className="btn-ghost mt-3 w-full text-[13px]">
            {abierto ? "Cerrar" : pasado ? "Ver mis entradas" : "Anotar / ver mis entradas"}
          </button>
        </div>

        {abierto && (
          <div className="border-t border-line p-[18px]">
            {!pasado && (
              <form onSubmit={(e) => anotarEntrada(e, ev.id)} className="mb-4 grid grid-cols-2 gap-2.5">
                <Field label="Nombre del comprador" className="col-span-2">
                  <input
                    required
                    className="input"
                    value={entradaForm.comprador_nombre}
                    onChange={(e) => setEntradaForm({ ...entradaForm, comprador_nombre: e.target.value })}
                  />
                </Field>
                <Field label="Teléfono">
                  <input
                    className="input"
                    inputMode="tel"
                    value={entradaForm.telefono}
                    onChange={(e) => setEntradaForm({ ...entradaForm, telefono: e.target.value })}
                  />
                </Field>
                <Field label="Cantidad">
                  <input
                    required
                    type="number"
                    min={1}
                    className="input"
                    value={entradaForm.cantidad}
                    onChange={(e) => setEntradaForm({ ...entradaForm, cantidad: e.target.value })}
                  />
                </Field>
                <Field label="Email (opcional)" className="col-span-2">
                  <input
                    type="email"
                    className="input"
                    value={entradaForm.email}
                    onChange={(e) => setEntradaForm({ ...entradaForm, email: e.target.value })}
                  />
                </Field>
                <Field label="Notas (opcional)" className="col-span-2">
                  <input
                    className="input"
                    value={entradaForm.notas}
                    onChange={(e) => setEntradaForm({ ...entradaForm, notas: e.target.value })}
                  />
                </Field>
                <label className="col-span-2 flex items-center gap-2 text-[13px] font-medium text-ink-soft">
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={entradaForm.pagado}
                    onChange={(e) => setEntradaForm({ ...entradaForm, pagado: e.target.checked })}
                  />
                  Ya pagó
                </label>
                <div className="col-span-2 flex justify-end">
                  <button type="submit" className="btn-primary" disabled={guardandoEntrada}>
                    {guardandoEntrada ? "Guardando…" : "Anotar entrada"}
                  </button>
                </div>
              </form>
            )}

            {me?.is_admin && (
              <label className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-ink-soft">
                <input type="checkbox" className="checkbox" checked={verTodas} onChange={(e) => setVerTodas(e.target.checked)} />
                Ver las entradas de todo el equipo
              </label>
            )}

            {lista.length === 0 ? (
              <p className="text-[13px] text-ink-faint">Todavía no hay entradas anotadas.</p>
            ) : (
              <div className="flex flex-col">
                {lista.map((en) => {
                  const wa = en.telefono ? waLink(en.telefono) : null;
                  const puedeEditar = en.owner_id === me?.id || me?.is_admin;
                  return (
                    <div key={en.id} className="flex items-start gap-2.5 border-t border-line py-2.5 first:border-t-0">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold">
                          {en.comprador_nombre}
                          <span className="ml-1.5 font-normal text-ink-faint">× {en.cantidad}</span>
                        </div>
                        <div className="text-[12px] text-ink-faint">
                          {en.telefono &&
                            (wa ? (
                              <a href={wa} target="_blank" rel="noreferrer" className="font-semibold text-accent">
                                {en.telefono}
                              </a>
                            ) : (
                              en.telefono
                            ))}
                          {en.telefono && en.email ? " · " : ""}
                          {en.email}
                        </div>
                        {en.notas && <div className="text-[12px] text-ink-soft">{en.notas}</div>}
                        {me?.is_admin && verTodas && en.owner_id !== me.id && (
                          <div className="text-[11px] text-ink-faint">Vendió: {nombres[en.owner_id] ?? "—"}</div>
                        )}
                      </div>
                      {puedeEditar && (
                        <div className="flex flex-none items-center gap-1.5">
                          <button
                            onClick={() => togglePagado(en)}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              en.pagado ? "bg-success-soft text-success" : "bg-warn-soft text-warn"
                            }`}
                          >
                            {en.pagado ? "Pagó" : "Sin pagar"}
                          </button>
                          <Tooltip label="Borrar">
                            <button onClick={() => borrarEntrada(en)} className="icon-btn text-danger">
                              <Trash2 size={14} strokeWidth={2} />
                            </button>
                          </Tooltip>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <section className="animate-in theme-eventos">
        <PageSkeleton />
      </section>
    );
  }

  return (
    <section className="animate-in theme-eventos">
      <SectionIntro
        id="eventos"
        title="Eventos importantes del equipo"
        tips={[
          "Un admin carga el evento (fecha, lugar, precio y una meta de entradas).",
          "Cada uno anota las entradas que vende, con nombre y teléfono del comprador — esos datos los ves vos y los admins.",
          "Tocá el teléfono de un comprador para escribirle por WhatsApp.",
        ]}
      />
      <SectionCover
        Icon={Ticket}
        title="Eventos"
        subtitle="Entradas vendidas para los eventos del equipo"
        actions={
          me?.is_admin ? (
            <button onClick={creando ? () => setCreando(false) : abrirNuevo} className="btn-ghost">
              {creando ? "Cancelar" : "+ Nuevo evento"}
            </button>
          ) : undefined
        }
      />

      {me?.is_admin && creando && (
        <form
          onSubmit={guardarEvento}
          className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]"
        >
          <Field label="Título" className="col-span-2">
            <input
              required
              className="input"
              placeholder="Evento presencial de septiembre"
              value={eventoForm.titulo}
              onChange={(e) => setEventoForm({ ...eventoForm, titulo: e.target.value })}
            />
          </Field>
          <Field label="Fecha">
            <input
              required
              type="date"
              className="input"
              value={eventoForm.fecha}
              onChange={(e) => setEventoForm({ ...eventoForm, fecha: e.target.value })}
            />
          </Field>
          <Field label="Hora">
            <input
              required
              type="time"
              className="input"
              value={eventoForm.hora}
              onChange={(e) => setEventoForm({ ...eventoForm, hora: e.target.value })}
            />
          </Field>
          <Field label="Lugar" className="col-span-2">
            <input className="input" value={eventoForm.lugar} onChange={(e) => setEventoForm({ ...eventoForm, lugar: e.target.value })} />
          </Field>
          <Field label="Precio de la entrada">
            <input
              type="number"
              min={0}
              step="0.01"
              className="input"
              value={eventoForm.precio}
              onChange={(e) => setEventoForm({ ...eventoForm, precio: e.target.value })}
            />
          </Field>
          <Field label="Meta de entradas">
            <input
              type="number"
              min={1}
              className="input"
              value={eventoForm.meta}
              onChange={(e) => setEventoForm({ ...eventoForm, meta: e.target.value })}
            />
          </Field>
          <Field label="Descripción (opcional)" className="col-span-2">
            <input
              className="input"
              value={eventoForm.descripcion}
              onChange={(e) => setEventoForm({ ...eventoForm, descripcion: e.target.value })}
            />
          </Field>
          <div className="col-span-2 flex justify-end">
            <button type="submit" className="btn-primary" disabled={guardandoEvento}>
              {guardandoEvento ? "Guardando…" : editandoId ? "Guardar cambios" : "Crear evento"}
            </button>
          </div>
        </form>
      )}

      {proximos.length === 0 && pasados.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
          <EmptyState variant="calendar" title="Todavía no hay eventos cargados">
            {me?.is_admin && (
              <button type="button" onClick={abrirNuevo} className="btn-primary mt-2">
                + Cargar el primero
              </button>
            )}
          </EmptyState>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {proximos.map((ev) => renderEvento(ev))}
          {pasados.length > 0 && (
            <details className="disclosure">
              <summary className="cursor-pointer px-1 py-2 text-[12px] font-semibold text-ink-faint">
                Eventos pasados ({pasados.length})
              </summary>
              <div className="mt-2 flex flex-col gap-4">{pasados.map((ev) => renderEvento(ev, true))}</div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
