"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Broadcast, BroadcastReaccion, Profile, Settings, TeamSaludRow } from "@/lib/database.types";
import { fmtDate } from "@/lib/utils";
import { PageSkeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast-provider";
import SectionIntro from "@/components/section-intro";
import EmptyState from "@/components/empty-state";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import Tooltip from "@/components/tooltip";
import { Trash2, HeartPulse } from "lucide-react";

export default function AdminPage() {
  const supabase = createClient();
  const [me, setMe] = useState<Profile | null>(null);
  const [miembros, setMiembros] = useState<Profile[]>([]);
  const [niveles, setNiveles] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [historial, setHistorial] = useState<Broadcast[]>([]);
  const [reacciones, setReacciones] = useState<BroadcastReaccion[]>([]);
  const [salud, setSalud] = useState<TeamSaludRow[]>([]);
  const REACCION_EMOJIS = ["🔥", "👏"];

  const [broadcastTitulo, setBroadcastTitulo] = useState("");
  const [broadcastCuerpo, setBroadcastCuerpo] = useState("");
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastOk, setBroadcastOk] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  const [privadoDestinatarios, setPrivadoDestinatarios] = useState<string[]>([]);
  const [privadoTitulo, setPrivadoTitulo] = useState("");
  const [privadoCuerpo, setPrivadoCuerpo] = useState("");
  const [privadoSending, setPrivadoSending] = useState(false);
  const [privadoOk, setPrivadoOk] = useState(false);
  const [privadoError, setPrivadoError] = useState<string | null>(null);

  const [encuestaPregunta, setEncuestaPregunta] = useState("");
  const [encuestaOpciones, setEncuestaOpciones] = useState(["", ""]);
  const [creandoEncuesta, setCreandoEncuesta] = useState(false);
  const [encuestaOk, setEncuestaOk] = useState(false);
  const [encuestaError, setEncuestaError] = useState<string | null>(null);

  const [adminError, setAdminError] = useState<string | null>(null);
  const [changingId, setChangingId] = useState<string | null>(null);
  const notify = useToast();
  const [tab, setTab] = useState<"comunicacion" | "equipo" | "comisiones" | "permisos">("comunicacion");

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: profile }, { data: todos }, { data: settings }, { data: broadcasts }, { data: reacc }, { data: saludData }] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("profiles").select("*").order("nombre"),
        supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("broadcasts").select("*").order("created_at", { ascending: false }).limit(50),
        supabase.from("broadcast_reacciones").select("*"),
        supabase.rpc("team_salud"),
      ]);

    setMe(profile ?? null);
    setMiembros(todos ?? []);
    setNiveles((settings?.comision_indirecta as Record<string, number>) ?? {});
    setHistorial(broadcasts ?? []);
    setReacciones(reacc ?? []);
    setSalud(saludData ?? []);
    setLoading(false);
  }

  async function toggleReaccion(broadcastId: string, emoji: string) {
    if (!me) return;
    const mia = reacciones.find((r) => r.broadcast_id === broadcastId && r.owner_id === me.id && r.emoji === emoji);
    if (mia) {
      setReacciones((prev) => prev.filter((r) => r !== mia));
      await supabase
        .from("broadcast_reacciones")
        .delete()
        .eq("broadcast_id", broadcastId)
        .eq("owner_id", me.id)
        .eq("emoji", emoji);
    } else {
      const nueva = { broadcast_id: broadcastId, owner_id: me.id, emoji, created_at: new Date().toISOString() };
      setReacciones((prev) => [...prev, nueva]);
      await supabase.from("broadcast_reacciones").insert({ broadcast_id: broadcastId, owner_id: me.id, emoji });
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveNiveles(next: Record<string, number>) {
    setNiveles(next);
    await supabase.from("settings").update({ comision_indirecta: next } satisfies Partial<Settings>).eq("id", 1);
  }

  function addNivel() {
    const keys = Object.keys(niveles).map(Number);
    const nextKey = keys.length ? Math.max(...keys) + 1 : 1;
    saveNiveles({ ...niveles, [String(nextKey)]: 10 });
  }

  function updateNivel(key: string, value: number) {
    saveNiveles({ ...niveles, [key]: value });
  }

  function removeNivel(key: string) {
    const next = { ...niveles };
    delete next[key];
    saveNiveles(next);
  }

  async function sendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!broadcastTitulo.trim() || !broadcastCuerpo.trim()) return;
    setBroadcastSending(true);
    setBroadcastOk(false);
    setBroadcastError(null);
    const res = await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "broadcast", titulo: broadcastTitulo.trim(), cuerpo: broadcastCuerpo.trim() }),
    });
    setBroadcastSending(false);
    if (res.ok) {
      setBroadcastTitulo("");
      setBroadcastCuerpo("");
      setBroadcastOk(true);
      setTimeout(() => setBroadcastOk(false), 3000);
      load();
    } else {
      const body = await res.json().catch(() => null);
      setBroadcastError(body?.error ?? "No pudimos enviar el mensaje. Probá de nuevo.");
    }
  }

  function toggleDestinatario(id: string) {
    setPrivadoDestinatarios((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function sendPrivado(e: React.FormEvent) {
    e.preventDefault();
    if (!privadoTitulo.trim() || !privadoCuerpo.trim() || privadoDestinatarios.length === 0) return;
    setPrivadoSending(true);
    setPrivadoOk(false);
    setPrivadoError(null);
    const res = await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "privado",
        titulo: privadoTitulo.trim(),
        cuerpo: privadoCuerpo.trim(),
        targetIds: privadoDestinatarios,
      }),
    });
    setPrivadoSending(false);
    if (res.ok) {
      setPrivadoTitulo("");
      setPrivadoCuerpo("");
      setPrivadoDestinatarios([]);
      setPrivadoOk(true);
      setTimeout(() => setPrivadoOk(false), 3000);
    } else {
      const b = await res.json().catch(() => null);
      setPrivadoError(b?.error ?? "No pudimos enviar el aviso. Probá de nuevo.");
    }
  }

  function updateOpcion(i: number, value: string) {
    setEncuestaOpciones((prev) => prev.map((o, idx) => (idx === i ? value : o)));
  }

  function addOpcion() {
    if (encuestaOpciones.length >= 6) return;
    setEncuestaOpciones((prev) => [...prev, ""]);
  }

  function removeOpcion(i: number) {
    if (encuestaOpciones.length <= 2) return;
    setEncuestaOpciones((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function crearEncuesta(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    const opciones = encuestaOpciones.map((o) => o.trim()).filter(Boolean);
    if (!encuestaPregunta.trim() || opciones.length < 2) return;
    setCreandoEncuesta(true);
    setEncuestaOk(false);
    setEncuestaError(null);

    const { error } = await supabase.from("encuestas").insert({
      pregunta: encuestaPregunta.trim(),
      opciones,
      created_by: me.id,
      created_by_nombre: me.nombre,
    });

    if (error) {
      setCreandoEncuesta(false);
      setEncuestaError("No pudimos crear la encuesta. Probá de nuevo.");
      return;
    }

    fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "broadcast",
        titulo: "📊 Nueva encuesta",
        cuerpo: encuestaPregunta.trim(),
      }),
    }).catch(() => {});

    setCreandoEncuesta(false);
    setEncuestaPregunta("");
    setEncuestaOpciones(["", ""]);
    setEncuestaOk(true);
    setTimeout(() => setEncuestaOk(false), 3000);
  }

  async function toggleAdmin(m: Profile) {
    setAdminError(null);
    setChangingId(m.id);
    const makeAdmin = !m.is_admin;
    const { error } = await supabase.rpc("set_admin", { target_id: m.id, make_admin: makeAdmin });
    setChangingId(null);
    if (error) {
      setAdminError(error.message);
      return;
    }
    setMiembros((prev) => prev.map((p) => (p.id === m.id ? { ...p, is_admin: makeAdmin } : p)));
    if (m.id === me?.id) setMe((prev) => (prev ? { ...prev, is_admin: makeAdmin } : prev));
    notify(makeAdmin ? `${m.nombre} ahora es admin` : `Se le quitó el admin a ${m.nombre}`);
  }

  const nivelKeys = Object.keys(niveles).map(Number).sort((a, b) => a - b);

  if (loading) {
    return (
      <section className="animate-in">
        <PageSkeleton />
      </section>
    );
  }

  if (!me?.is_admin) {
    return (
      <section className="animate-in">
        <div className="mb-6">
          <h2 className="font-display text-[26px] font-semibold">Admin</h2>
        </div>
        <p className="text-[13px] text-ink-soft">No tenés permisos de administrador.</p>
      </section>
    );
  }

  return (
    <section className="animate-in">
      <SectionIntro
        id="admin"
        title="Panel de administrador"
        tips={[
          "Los mensajes que mandes le llegan como notificación (y push) a todo el equipo, y quedan en el historial.",
          "La comisión por nivel es la que se usa para calcular la comisión indirecta de todos.",
          "Tiene que quedar al menos un admin siempre — no vas a poder sacarte el último.",
        ]}
      />
      <div className="mb-6">
        <h2 className="font-display text-[26px] font-semibold">Admin</h2>
        <div className="mt-1 text-[13px] text-ink-soft">
          Mensajes a todo el equipo, comisión por nivel y permisos de administrador
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-0.5 rounded-lg bg-surface-2 p-[3px]">
        {(
          [
            ["comunicacion", "Comunicación"],
            ["equipo", "Equipo"],
            ["comisiones", "Comisiones"],
            ["permisos", "Permisos"],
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

      {tab === "comunicacion" && (
        <>
      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">Enviar mensaje al equipo</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">Le llega como notificación a todos, vos incluido.</div>
        </div>
        <form onSubmit={sendBroadcast} className="flex flex-col gap-2.5 p-[18px]">
          <input
            value={broadcastTitulo}
            onChange={(e) => setBroadcastTitulo(e.target.value)}
            placeholder="Título — ej: Cambio en la comisión de nivel 1"
            required
            className="input"
          />
          <textarea
            value={broadcastCuerpo}
            onChange={(e) => setBroadcastCuerpo(e.target.value)}
            placeholder="Mensaje…"
            required
            rows={3}
            className="input resize-none"
          />
          {broadcastError && <p className="text-[12px] text-danger">{broadcastError}</p>}
          <div className="flex items-center justify-end gap-3">
            {broadcastOk && <span className="text-[12px] font-semibold text-success">Enviado ✓</span>}
            <button type="submit" className="btn-primary" disabled={broadcastSending}>
              {broadcastSending ? "Enviando…" : "Enviar a todo el equipo"}
            </button>
          </div>
        </form>
      </div>

      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">Aviso privado</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">
            Le llega solo a quien elijas, no a todo el equipo — no queda en el historial público.
          </div>
        </div>
        <form onSubmit={sendPrivado} className="flex flex-col gap-2.5 p-[18px]">
          <div>
            <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
              Destinatarios
            </label>
            <div className="flex flex-wrap gap-1.5">
              {miembros.map((m) => {
                const selected = privadoDestinatarios.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleDestinatario(m.id)}
                    className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                      selected ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft hover:bg-surface-2"
                    }`}
                  >
                    {m.nombre}
                  </button>
                );
              })}
            </div>
          </div>
          <input
            value={privadoTitulo}
            onChange={(e) => setPrivadoTitulo(e.target.value)}
            placeholder="Título — ej: Cliente pendiente de calificar"
            required
            className="input"
          />
          <textarea
            value={privadoCuerpo}
            onChange={(e) => setPrivadoCuerpo(e.target.value)}
            placeholder="Mensaje…"
            required
            rows={3}
            className="input resize-none"
          />
          {privadoError && <p className="text-[12px] text-danger">{privadoError}</p>}
          <div className="flex items-center justify-end gap-3">
            {privadoOk && <span className="text-[12px] font-semibold text-success">Enviado ✓</span>}
            <button type="submit" className="btn-primary" disabled={privadoSending || privadoDestinatarios.length === 0}>
              {privadoSending
                ? "Enviando…"
                : `Enviar a ${privadoDestinatarios.length || ""} ${privadoDestinatarios.length === 1 ? "persona" : "personas"}`.trim()}
            </button>
          </div>
        </form>
      </div>

      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">📊 Encuesta rápida</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">
            Le llega a todo el equipo como aviso, y los resultados se ven en vivo en Equipo.
          </div>
        </div>
        <form onSubmit={crearEncuesta} className="flex flex-col gap-2.5 p-[18px]">
          <input
            value={encuestaPregunta}
            onChange={(e) => setEncuestaPregunta(e.target.value)}
            placeholder="Pregunta — ej: ¿Mejor día para la próxima llamada grupal?"
            required
            className="input"
          />
          <div className="flex flex-col gap-1.5">
            {encuestaOpciones.map((o, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  value={o}
                  onChange={(e) => updateOpcion(i, e.target.value)}
                  placeholder={`Opción ${i + 1}`}
                  className="input"
                />
                {encuestaOpciones.length > 2 && (
                  <Tooltip label="Quitar opción">
                    <button type="button" onClick={() => removeOpcion(i)} className="icon-btn flex-none text-danger">
                      <Trash2 size={14} strokeWidth={2} />
                    </button>
                  </Tooltip>
                )}
              </div>
            ))}
          </div>
          {encuestaOpciones.length < 6 && (
            <button type="button" onClick={addOpcion} className="btn-ghost self-start text-[12px]">
              + Agregar opción
            </button>
          )}
          {encuestaError && <p className="text-[12px] text-danger">{encuestaError}</p>}
          <div className="flex items-center justify-end gap-3">
            {encuestaOk && <span className="text-[12px] font-semibold text-success">Creada ✓</span>}
            <button type="submit" className="btn-primary" disabled={creandoEncuesta}>
              {creandoEncuesta ? "Creando…" : "Crear encuesta"}
            </button>
          </div>
        </form>
      </div>

      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">Historial de mensajes</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">Todos los mensajes enviados a todo el equipo, más recientes primero.</div>
        </div>
        <div className="max-h-[340px] overflow-y-auto">
          {historial.length === 0 ? (
            <EmptyState variant="inbox" title="Todavía no se envió ningún mensaje" />
          ) : (
            historial.map((b) => (
              <div key={b.id} className="flex items-start gap-2.5 border-t border-line p-[18px] first:border-t-0">
                <Avatar nombre={b.from_nombre} url={null} userId={b.from_id} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="rounded-2xl rounded-tl-sm bg-surface-2 px-3.5 py-2.5">
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">{b.titulo}</span>
                      <span className="flex-none text-[11px] text-ink-faint">{fmtDate(b.created_at.slice(0, 10))}</span>
                    </div>
                    <p className="text-[13px] text-ink-soft">{b.cuerpo}</p>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="text-[11px] text-ink-faint">{b.from_nombre}</p>
                    <div className="flex items-center gap-1">
                      {REACCION_EMOJIS.map((emoji) => {
                        const delMensaje = reacciones.filter((r) => r.broadcast_id === b.id && r.emoji === emoji);
                        const mia = me && delMensaje.some((r) => r.owner_id === me.id);
                        return (
                          <button
                            key={emoji}
                            onClick={() => toggleReaccion(b.id, emoji)}
                            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                              mia ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-faint hover:bg-surface-2"
                            }`}
                          >
                            {emoji} {delMensaje.length > 0 && delMensaje.length}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
        </>
      )}

      {tab === "equipo" && (
      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
            <HeartPulse size={16} strokeWidth={2} /> Salud del equipo
          </h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">
            Días sin cargar nada y clientes calificados en los últimos 30 días — de mayor a menor riesgo
          </div>
        </div>
        <div className="flex flex-col">
          {salud.map((r) => {
            const riesgo = r.dias_sin_actividad >= 14 ? "alto" : r.dias_sin_actividad >= 7 ? "medio" : "ok";
            return (
              <div
                key={r.member_id}
                className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
              >
                <ProfileLink id={r.member_id} className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar nombre={r.nombre} url={r.avatar_url} size={24} />
                  <span className="truncate text-[13px] font-semibold">{r.nombre}</span>
                </ProfileLink>
                <span className="flex-none text-[12px] text-ink-faint">
                  {r.calificados_30d} calificado{r.calificados_30d === 1 ? "" : "s"} (30d)
                </span>
                <span
                  className="flex-none rounded-full px-2 py-0.5 text-[11px] font-bold"
                  style={
                    riesgo === "alto"
                      ? { background: "var(--danger-soft)", color: "var(--danger)" }
                      : riesgo === "medio"
                        ? { background: "var(--warn-soft)", color: "var(--warn)" }
                        : { background: "var(--success-soft)", color: "var(--success)" }
                  }
                >
                  {r.ultima_actividad ? `${r.dias_sin_actividad}d sin cargar` : "sin actividad nunca"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      )}

      {tab === "comisiones" && (
      <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">Comisión por nivel</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">
            Nivel 1 son los clientes de la gente que invitó cada uno directo, Nivel 2 los de quienes
            invitaron sus invitados, y así.
          </div>
        </div>
        <div className="p-[18px]">
          <div className="mb-3 flex flex-col gap-2.5">
            {nivelKeys.map((k) => (
              <div key={k} className="flex items-end gap-2.5">
                <div className="w-[110px] flex-none">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                    Nivel {k}
                  </div>
                  <div className="mt-1.5 text-[12px] text-ink-faint">
                    a {k} salto{k > 1 ? "s" : ""}
                  </div>
                </div>
                <div className="flex-1">
                  <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                    Monto por calificado (USD)
                  </label>
                  <input
                    type="number"
                    value={niveles[String(k)]}
                    onChange={(e) => updateNivel(String(k), Number(e.target.value))}
                    className="input mt-1.5"
                  />
                </div>
                <Tooltip label="Quitar nivel">
                  <button onClick={() => removeNivel(String(k))} className="icon-btn text-danger mb-0.5">
                    <Trash2 size={14} strokeWidth={2} />
                  </button>
                </Tooltip>
              </div>
            ))}
          </div>
          <button onClick={addNivel} className="btn-ghost">
            + Agregar nivel
          </button>
        </div>
      </div>
      )}

      {tab === "permisos" && (
      <div className="rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
        <div className="border-b border-line p-[18px]">
          <h3 className="text-[15px] font-semibold">Permisos de administrador</h3>
          <div className="mt-0.5 text-[12px] text-ink-soft">
            Un admin puede editar la comisión por nivel y enviar mensajes a todo el equipo. Tiene que
            quedar al menos uno.
          </div>
        </div>
        {adminError && (
          <p className="border-b border-line bg-danger-soft px-[18px] py-2.5 text-[13px] text-danger">
            {adminError}
          </p>
        )}
        <div className="flex flex-col">
          {miembros.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 border-t border-line px-[18px] py-3 first:border-t-0"
            >
              <ProfileLink id={m.id} className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold">{m.nombre}</span>
                  {m.id === me?.id && <span className="flex-none text-[11px] text-ink-faint">(vos)</span>}
                </div>
                <div className="text-[12px] text-ink-faint">Se unió el {fmtDate(m.created_at.slice(0, 10))}</div>
              </ProfileLink>
              <button
                onClick={() => toggleAdmin(m)}
                disabled={changingId === m.id}
                className={`flex-none rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  m.is_admin ? "bg-accent-soft text-accent" : "border border-line text-ink-soft hover:bg-surface-2"
                }`}
              >
                {changingId === m.id ? "…" : m.is_admin ? "Admin ✓" : "Hacer admin"}
              </button>
            </div>
          ))}
        </div>
      </div>
      )}
    </section>
  );
}
