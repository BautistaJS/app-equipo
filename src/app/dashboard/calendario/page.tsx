"use client";

import { useRefreshEvent } from "@/lib/use-refresh-event";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { EventoAsistencia, EventoCalendario, EventoEnlace, Profile, SolicitudLlamada } from "@/lib/database.types";
import { fmtDateTime } from "@/lib/utils";
import { PageSkeleton } from "@/components/skeleton";
import SectionIntro from "@/components/section-intro";
import { useToast } from "@/components/toast-provider";
import { useUndoDelete } from "@/lib/use-undo-delete";
import UndoToast from "@/components/undo-toast";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import Tooltip from "@/components/tooltip";
import { CalendarDays, Bell, Trash2, Lock, Video } from "lucide-react";
import SectionCover from "@/components/section-cover";
import EmptyState from "@/components/empty-state";

const emptyEventoForm = { titulo: "", descripcion: "", fecha: "", hora: "", avisar: true };
const emptySolicitudForm = { tipo: "grupal" as "grupal" | "individual", adminId: "", motivo: "" };

export default function CalendarioPage() {
  const supabase = createClient();
  useRefreshEvent(load);
  const notify = useToast();
  const { toast, scheduleDelete, undo } = useUndoDelete();

  const [me, setMe] = useState<Profile | null>(null);
  const [admins, setAdmins] = useState<Profile[]>([]);
  const [eventos, setEventos] = useState<EventoCalendario[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudLlamada[]>([]);
  const [asistencias, setAsistencias] = useState<EventoAsistencia[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [enlaces, setEnlaces] = useState<Record<string, string>>({});
  const [enlaceEdit, setEnlaceEdit] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [eventoForm, setEventoForm] = useState(emptyEventoForm);
  const [creandoEvento, setCreandoEvento] = useState(false);

  const [solicitudForm, setSolicitudForm] = useState(emptySolicitudForm);
  const [enviandoSolicitud, setEnviandoSolicitud] = useState(false);

  const [agendando, setAgendando] = useState<string | null>(null);
  const [agendaFecha, setAgendaFecha] = useState("");
  const [agendaHora, setAgendaHora] = useState("");

  const tituloRef = useRef<HTMLInputElement>(null);
  const motivoRef = useRef<HTMLTextAreaElement>(null);

  function enfocarFormEvento() {
    tituloRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    tituloRef.current?.focus();
  }

  function enfocarFormSolicitud() {
    motivoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    motivoRef.current?.focus();
  }

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [
      { data: profile },
      { data: adminsData },
      { data: eventosData },
      { data: solicitudesData },
      { data: asistenciasData },
      { data: avatarRows },
      { data: enlacesData },
    ] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("profiles").select("*").eq("is_admin", true).order("nombre"),
      supabase.from("eventos_calendario").select("*").order("fecha_hora", { ascending: true }),
      supabase.from("solicitudes_llamada").select("*").order("created_at", { ascending: false }),
      supabase.from("evento_asistencia").select("*"),
      supabase.from("profiles").select("id, avatar_url"),
      supabase.from("evento_enlaces").select("*"),
    ]);

    setMe(profile ?? null);
    setAdmins(adminsData ?? []);
    setEventos(eventosData ?? []);
    setSolicitudes(solicitudesData ?? []);
    setAsistencias(asistenciasData ?? []);
    setAvatars(Object.fromEntries((avatarRows ?? []).map((p) => [p.id, p.avatar_url])));
    setEnlaces(Object.fromEntries(((enlacesData ?? []) as EventoEnlace[]).map((e) => [e.evento_id, e.enlace])));
    setLoading(false);
  }

  async function confirmarAsistencia(eventoId: string, confirmado: boolean) {
    if (!me) return;
    setAsistencias((prev) => [
      ...prev.filter((a) => !(a.evento_id === eventoId && a.owner_id === me.id)),
      { evento_id: eventoId, owner_id: me.id, owner_nombre: me.nombre, confirmado, created_at: new Date().toISOString() },
    ]);
    const { error } = await supabase
      .from("evento_asistencia")
      .upsert({ evento_id: eventoId, owner_id: me.id, owner_nombre: me.nombre, confirmado }, { onConflict: "evento_id,owner_id" });
    if (error) {
      notify("No pudimos guardar tu respuesta. Probá de nuevo.", "error");
      load();
      return;
    }
    notify(confirmado ? "Confirmaste tu asistencia" : "Marcaste que no vas");
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ahora = new Date().getTime();
  const eventosFuturos = eventos.filter((e) => new Date(e.fecha_hora).getTime() >= ahora - 60 * 60 * 1000);
  const eventosPasados = eventos.filter((e) => !eventosFuturos.includes(e));

  // Agenda tipo Google Calendar: agrupa por Hoy / Mañana / Esta semana / Más adelante,
  // en vez de una lista plana — así se ve de un vistazo qué hay que hacer pronto.
  function bucketAgenda(fechaHora: string): string {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const d = new Date(fechaHora);
    d.setHours(0, 0, 0, 0);
    const dias = Math.round((d.getTime() - hoy.getTime()) / (24 * 60 * 60 * 1000));
    if (dias <= 0) return "Hoy";
    if (dias === 1) return "Mañana";
    if (dias <= 7) return "Esta semana";
    return "Más adelante";
  }

  async function handleCrearEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!me || !eventoForm.titulo.trim() || !eventoForm.fecha || !eventoForm.hora) return;
    setCreandoEvento(true);
    const fechaHora = new Date(`${eventoForm.fecha}T${eventoForm.hora}`).toISOString();
    const { error } = await supabase.from("eventos_calendario").insert({
      created_by: me.id,
      titulo: eventoForm.titulo.trim(),
      descripcion: eventoForm.descripcion.trim() || null,
      fecha_hora: fechaHora,
    });
    setCreandoEvento(false);
    if (error) {
      notify("No pudimos crear el evento. Probá de nuevo.", "error");
      return;
    }
    if (eventoForm.avisar) {
      await fetch("/api/push/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "broadcast",
          titulo: `📅 Llamada grupal: ${eventoForm.titulo.trim()}`,
          cuerpo: `${fmtDateTime(fechaHora)}${eventoForm.descripcion.trim() ? " — " + eventoForm.descripcion.trim() : ""}`,
        }),
      });
    }
    setEventoForm(emptyEventoForm);
    notify("Llamada agendada");
    load();
  }

  async function guardarEnlace(eventoId: string) {
    if (!me) return;
    const valor = (enlaceEdit[eventoId] ?? enlaces[eventoId] ?? "").trim();
    const { error } = valor
      ? await supabase.from("evento_enlaces").upsert({ evento_id: eventoId, enlace: valor, updated_by: me.id, updated_at: new Date().toISOString() })
      : await supabase.from("evento_enlaces").delete().eq("evento_id", eventoId);
    if (error) {
      notify("No pudimos guardar el enlace. Probá de nuevo.", "error");
      return;
    }
    setEnlaces((prev) => {
      const next = { ...prev };
      if (valor) next[eventoId] = valor;
      else delete next[eventoId];
      return next;
    });
    setEnlaceEdit((prev) => {
      const next = { ...prev };
      delete next[eventoId];
      return next;
    });
    notify(valor ? "Enlace guardado — lo ven los que confirmaron" : "Enlace quitado");
  }

  function eliminarEvento(ev: EventoCalendario) {
    setEventos((prev) => prev.filter((e) => e.id !== ev.id));
    scheduleDelete(
      `Eliminaste "${ev.titulo}"`,
      async () => {
        await supabase.from("eventos_calendario").delete().eq("id", ev.id);
      },
      () => load(),
    );
  }

  async function notificarEvento(ev: EventoCalendario) {
    await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "broadcast",
        titulo: `📅 Recordatorio: ${ev.titulo}`,
        cuerpo: `${fmtDateTime(ev.fecha_hora)}${ev.descripcion ? " — " + ev.descripcion : ""}`,
      }),
    });
    notify("Aviso enviado a todo el equipo");
  }

  async function handleSolicitar(e: React.FormEvent) {
    e.preventDefault();
    if (!me || !solicitudForm.motivo.trim()) return;
    if (solicitudForm.tipo === "individual" && !solicitudForm.adminId) return;
    setEnviandoSolicitud(true);
    const admin = admins.find((a) => a.id === solicitudForm.adminId);
    const { error } = await supabase.from("solicitudes_llamada").insert({
      owner_id: me.id,
      owner_nombre: me.nombre,
      tipo: solicitudForm.tipo,
      admin_id: solicitudForm.tipo === "individual" ? solicitudForm.adminId : null,
      admin_nombre: solicitudForm.tipo === "individual" ? admin?.nombre ?? null : null,
      motivo: solicitudForm.motivo.trim(),
    });
    setEnviandoSolicitud(false);
    if (error) {
      notify("No pudimos enviar la solicitud. Probá de nuevo.", "error");
      return;
    }
    setSolicitudForm(emptySolicitudForm);
    notify("Solicitud enviada");
    load();
  }

  function abrirAgendar(s: SolicitudLlamada) {
    setAgendando(s.id);
    setAgendaFecha("");
    setAgendaHora("");
  }

  async function confirmarAgendar(s: SolicitudLlamada) {
    if (!agendaFecha || !agendaHora) return;
    const fechaHora = new Date(`${agendaFecha}T${agendaHora}`).toISOString();
    const { error } = await supabase
      .from("solicitudes_llamada")
      .update({ estado: "agendada", fecha_hora: fechaHora })
      .eq("id", s.id);
    if (error) {
      notify("No pudimos agendar. Probá de nuevo.", "error");
      return;
    }
    await supabase.rpc("notify_user", {
      target_id: s.owner_id,
      p_titulo: "Tu llamada quedó agendada",
      p_cuerpo: `${s.tipo === "individual" ? `Con ${s.admin_nombre} — ` : ""}${fmtDateTime(fechaHora)}`,
    });
    setAgendando(null);
    notify(`Llamada con ${s.owner_nombre} agendada`);
    load();
  }

  async function rechazarSolicitud(s: SolicitudLlamada) {
    const { error } = await supabase.from("solicitudes_llamada").update({ estado: "rechazada" }).eq("id", s.id);
    if (error) return;
    await supabase.rpc("notify_user", {
      target_id: s.owner_id,
      p_titulo: "Tu solicitud de llamada fue rechazada",
      p_cuerpo: `Motivo que habías puesto: "${s.motivo}"`,
    });
    notify(`Solicitud de ${s.owner_nombre} rechazada`);
    load();
  }

  const misSolicitudes = me ? solicitudes.filter((s) => s.owner_id === me.id) : [];
  const solicitudesPendientes = solicitudes.filter((s) => s.estado === "pendiente");

  if (loading) {
    return (
      <section className="animate-in theme-calendario">
        <PageSkeleton />
      </section>
    );
  }

  return (
    <section className="animate-in theme-calendario">
      <SectionIntro
        id="calendario"
        title="Coordiná las llamadas del equipo"
        tips={[
          "Acá se ven todas las llamadas grupales que agenda un admin, con notificación incluida.",
          "¿Necesitás una llamada puntual? Solicitala — grupal o individual con quien elijas — y contá el motivo.",
          "Un admin la acepta con fecha y hora, o la rechaza — en los dos casos te llega el aviso.",
          "Confirmá si vas o no a cada llamada grupal con los botones ✅/❌ — todos ven quién confirmó.",
        ]}
      />
      <SectionCover
        Icon={CalendarDays}
        title="Calendario"
        subtitle="Llamadas grupales del equipo y solicitudes de llamada"
      />

      {me?.is_admin && (
        <form
          onSubmit={handleCrearEvento}
          className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]"
        >
          <Field label="Título" className="col-span-2">
            <input
              ref={tituloRef}
              required
              value={eventoForm.titulo}
              onChange={(e) => setEventoForm({ ...eventoForm, titulo: e.target.value })}
              placeholder="Llamada semanal del equipo"
              className="input"
            />
          </Field>
          <Field label="Fecha">
            <input
              required
              type="date"
              value={eventoForm.fecha}
              onChange={(e) => setEventoForm({ ...eventoForm, fecha: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Hora">
            <input
              required
              type="time"
              value={eventoForm.hora}
              onChange={(e) => setEventoForm({ ...eventoForm, hora: e.target.value })}
              className="input"
            />
          </Field>
          <Field label="Descripción (opcional)" className="col-span-2">
            <input
              value={eventoForm.descripcion}
              onChange={(e) => setEventoForm({ ...eventoForm, descripcion: e.target.value })}
              placeholder="Link, agenda, lo que haga falta"
              className="input"
            />
          </Field>
          <div className="col-span-2 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[13px] font-medium text-ink-soft">
              <input
                type="checkbox"
                checked={eventoForm.avisar}
                onChange={(e) => setEventoForm({ ...eventoForm, avisar: e.target.checked })}
                className="checkbox"
              />
              Avisar a todo el equipo ahora
            </label>
            <button type="submit" className="btn-primary" disabled={creandoEvento}>
              {creandoEvento ? "Agendando…" : "Agendar llamada grupal"}
            </button>
          </div>
        </form>
      )}

      <div className="card-accent-top mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
            <CalendarDays size={16} strokeWidth={2} /> Próximas llamadas grupales
          </h3>
        </div>
        <div className="flex flex-col gap-2.5 p-[18px]">
          {eventosFuturos.length === 0 ? (
            <EmptyState variant="calendar" title="No hay llamadas grupales agendadas">
              {me?.is_admin && (
                <button type="button" onClick={enfocarFormEvento} className="btn-primary mt-2">
                  + Agendar la primera
                </button>
              )}
            </EmptyState>
          ) : (
            eventosFuturos.map((ev, idx) => {
              const asistenciasEvento = asistencias.filter((a) => a.evento_id === ev.id);
              const confirmados = asistenciasEvento.filter((a) => a.confirmado);
              const miRespuesta = me ? asistenciasEvento.find((a) => a.owner_id === me.id) : undefined;
              const bucket = bucketAgenda(ev.fecha_hora);
              const mostrarBucket = idx === 0 || bucketAgenda(eventosFuturos[idx - 1].fecha_hora) !== bucket;
              return (
                <div key={ev.id}>
                  {mostrarBucket && (
                    <div className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-ink-faint first:mt-0">
                      {bucket}
                    </div>
                  )}
                <div className="card-hover rounded-lg border border-line px-[18px] py-3">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold">{ev.titulo}</div>
                      <div className="text-[12px] text-ink-faint">
                        {fmtDateTime(ev.fecha_hora)}
                        {ev.descripcion ? ` — ${ev.descripcion}` : ""}
                      </div>
                    </div>
                    {me?.is_admin && (
                      <div className="flex flex-none gap-1">
                        <Tooltip label="Notificar de nuevo">
                          <button onClick={() => notificarEvento(ev)} className="icon-btn">
                            <Bell size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                        <Tooltip label="Eliminar">
                          <button onClick={() => eliminarEvento(ev)} className="icon-btn text-danger">
                            <Trash2 size={14} strokeWidth={2} />
                          </button>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => confirmarAsistencia(ev.id, true)}
                        className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                          miRespuesta?.confirmado
                            ? "bg-success-soft text-success"
                            : "border border-line text-ink-soft hover:bg-surface-2"
                        }`}
                      >
                        ✅ Voy
                      </button>
                      <button
                        onClick={() => confirmarAsistencia(ev.id, false)}
                        className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                          miRespuesta && !miRespuesta.confirmado
                            ? "bg-danger-soft text-danger"
                            : "border border-line text-ink-soft hover:bg-surface-2"
                        }`}
                      >
                        ❌ No voy
                      </button>
                    </div>
                  </div>
                  {me?.is_admin && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        className="input"
                        placeholder="Enlace de la reunión (solo lo ven los que confirmaron)"
                        value={enlaceEdit[ev.id] ?? enlaces[ev.id] ?? ""}
                        onChange={(e) => setEnlaceEdit((prev) => ({ ...prev, [ev.id]: e.target.value }))}
                      />
                      <button
                        type="button"
                        onClick={() => guardarEnlace(ev.id)}
                        disabled={enlaceEdit[ev.id] === undefined}
                        className="btn-primary flex-none px-3 py-1.5 text-[12px] disabled:opacity-40"
                      >
                        Guardar
                      </button>
                    </div>
                  )}
                  {enlaces[ev.id] && (miRespuesta?.confirmado || me?.is_admin) ? (
                    <a
                      href={enlaces[ev.id]}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary mt-2 inline-flex items-center gap-1.5 text-[13px]"
                    >
                      <Video size={14} strokeWidth={2} /> Entrar a la reunión
                    </a>
                  ) : !me?.is_admin && !miRespuesta?.confirmado ? (
                    <p className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-faint">
                      <Lock size={12} strokeWidth={2} /> Confirmá que vas para ver el enlace de la reunión
                    </p>
                  ) : null}
                  {confirmados.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {confirmados.map((a) => (
                        <ProfileLink
                          key={a.owner_id}
                          id={a.owner_id}
                          className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-1 pl-1 pr-2.5"
                        >
                          <Avatar nombre={a.owner_nombre} url={avatars[a.owner_id] ?? null} size={18} />
                          <span className="text-[12px] font-semibold">{a.owner_nombre}</span>
                        </ProfileLink>
                      ))}
                    </div>
                  )}
                </div>
                </div>
              );
            })
          )}
        </div>
        {eventosPasados.length > 0 && (
          <details className="disclosure border-t border-line">
            <summary className="cursor-pointer px-[18px] py-2.5 text-[12px] font-semibold text-ink-faint">
              Ver llamadas pasadas ({eventosPasados.length})
            </summary>
            <div className="flex flex-col">
              {eventosPasados.map((ev) => (
                <div key={ev.id} className="flex items-center gap-3 border-t border-line px-[18px] py-2.5">
                  <div className="min-w-0 flex-1 opacity-60">
                    <div className="text-[13px] font-semibold">{ev.titulo}</div>
                    <div className="text-[11px] text-ink-faint">{fmtDateTime(ev.fecha_hora)}</div>
                  </div>
                  {me?.is_admin && (
                    <Tooltip label="Eliminar">
                      <button onClick={() => eliminarEvento(ev)} className="icon-btn text-danger">
                        <Trash2 size={14} strokeWidth={2} />
                      </button>
                    </Tooltip>
                  )}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>

      {!me?.is_admin && (
        <form
          onSubmit={handleSolicitar}
          className="mb-5 flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]"
        >
          <h3 className="text-[15px] font-semibold">Solicitar una llamada</h3>
          <div className="flex gap-0.5 rounded-lg bg-surface-2 p-[3px]">
            {(["grupal", "individual"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSolicitudForm({ ...solicitudForm, tipo: t })}
                className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${
                  solicitudForm.tipo === t ? "bg-surface text-accent shadow-sm" : "text-ink-soft"
                }`}
              >
                {t === "grupal" ? "Grupal" : "Individual"}
              </button>
            ))}
          </div>
          {solicitudForm.tipo === "individual" && (
            <Field label="¿Con quién?">
              <select
                required
                value={solicitudForm.adminId}
                onChange={(e) => setSolicitudForm({ ...solicitudForm, adminId: e.target.value })}
                className="input"
              >
                <option value="">Elegir admin…</option>
                {admins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Motivo">
            <textarea
              ref={motivoRef}
              required
              value={solicitudForm.motivo}
              onChange={(e) => setSolicitudForm({ ...solicitudForm, motivo: e.target.value })}
              placeholder="Contá para qué necesitás la llamada…"
              rows={3}
              className="input resize-none"
            />
          </Field>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={enviandoSolicitud}>
              {enviandoSolicitud ? "Enviando…" : "Enviar solicitud"}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">{me?.is_admin ? "Solicitudes del equipo" : "Mis solicitudes"}</h3>
          {me?.is_admin && solicitudesPendientes.length > 0 && (
            <div className="mt-0.5 text-[12px] text-warn">
              {solicitudesPendientes.length} pendiente{solicitudesPendientes.length === 1 ? "" : "s"}
            </div>
          )}
        </div>
        <div className="flex flex-col">
          {(me?.is_admin ? solicitudes : misSolicitudes).length === 0 ? (
            <EmptyState
              variant="calendar"
              title={me?.is_admin ? "Nadie pidió una llamada todavía" : "Todavía no pediste ninguna llamada"}
            >
              {!me?.is_admin && (
                <button type="button" onClick={enfocarFormSolicitud} className="btn-primary mt-2">
                  + Solicitar una llamada
                </button>
              )}
            </EmptyState>
          ) : (
            (me?.is_admin ? solicitudes : misSolicitudes).map((s) => (
              <div key={s.id} className="border-t border-line px-[18px] py-3 first:border-t-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold">
                    {me?.is_admin ? s.owner_nombre : s.tipo === "individual" ? `Con ${s.admin_nombre}` : "Grupal"}
                    <span className="ml-1.5 font-normal text-ink-faint">
                      · {s.tipo === "individual" ? `individual con ${s.admin_nombre}` : "grupal"}
                    </span>
                  </div>
                  <EstadoBadge estado={s.estado} />
                </div>
                <p className="mt-1 text-[13px] text-ink-soft">{s.motivo}</p>
                {s.estado === "agendada" && s.fecha_hora && (
                  <p className="mt-1 text-[12px] font-semibold text-success">📅 {fmtDateTime(s.fecha_hora)}</p>
                )}
                {me?.is_admin && s.estado === "pendiente" && (
                  <div className="mt-2.5">
                    {agendando === s.id ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <Field label="Fecha">
                          <input
                            type="date"
                            value={agendaFecha}
                            onChange={(e) => setAgendaFecha(e.target.value)}
                            className="input"
                          />
                        </Field>
                        <Field label="Hora">
                          <input
                            type="time"
                            value={agendaHora}
                            onChange={(e) => setAgendaHora(e.target.value)}
                            className="input"
                          />
                        </Field>
                        <button onClick={() => confirmarAgendar(s)} className="btn-primary">
                          Confirmar
                        </button>
                        <button onClick={() => setAgendando(null)} className="btn-ghost">
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button onClick={() => abrirAgendar(s)} className="btn-primary">
                          Agendar
                        </button>
                        <button onClick={() => rechazarSolicitud(s)} className="btn-ghost text-danger">
                          Rechazar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
      <UndoToast label={toast} onUndo={undo} />
    </section>
  );
}

function EstadoBadge({ estado }: { estado: SolicitudLlamada["estado"] }) {
  if (estado === "agendada") {
    return (
      <span className="flex-none rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
        Agendada
      </span>
    );
  }
  if (estado === "rechazada") {
    return (
      <span className="flex-none rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger">
        Rechazada
      </span>
    );
  }
  return (
    <span className="flex-none rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn">
      Pendiente
    </span>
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
