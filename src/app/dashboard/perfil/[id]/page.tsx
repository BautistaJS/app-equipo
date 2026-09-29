"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { EventoEquipo, Profile } from "@/lib/database.types";
import NivelEmblem from "@/components/nivel-emblem";
import { altoCordillera, nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import { computeStreak, fmtDate, lastSeenLabel, longestStreakInWindow, monthLabel } from "@/lib/utils";
import { actividadInfo } from "@/lib/actividades";
import Avatar from "@/components/avatar";
import TarjetaInclinable from "@/components/tarjeta-inclinable";
import Badges, { BadgeDef, BADGE_ICONS, BADGE_LABELS } from "@/components/badges";
import { PageSkeleton } from "@/components/skeleton";
import { useOnlinePresence } from "@/components/online-presence";
import { useToast } from "@/components/toast-provider";
import { celebrarPuntosRegalo } from "@/lib/celebrations";
import { ArrowLeft, Pencil } from "lucide-react";

const EVENTO_ICON: Partial<Record<EventoEquipo["tipo"], string>> = {
  cliente_nuevo: "🥳",
  cliente_calificado: "🏅",
};

type ItemActividad = { id: string; created_at: string; emoji: string; label: string; fechaLabel: string };

/** Fecha + hora compacta ("23 sept, 23:58") — con hora, para que se note si alguien
 * cargó varias tareas de golpe en vez de a lo largo del día (control de legitimidad
 * de quién entra al podio). */
function fmtFechaHora(iso: string) {
  return new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function PerfilPublicoPage() {
  const supabase = createClient();
  const params = useParams<{ id: string }>();
  const targetId = params.id;

  const [meId, setMeId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [referrer, setReferrer] = useState<Profile | null>(null);
  const [streak, setStreak] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [mejorMes, setMejorMes] = useState<{ label: string; count: number } | null>(null);
  const [actividad, setActividad] = useState<ItemActividad[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const online = useOnlinePresence();
  const notify = useToast();
  const [soyAdmin, setSoyAdmin] = useState(false);
  const [ptsForm, setPtsForm] = useState({ puntos: "", mensaje: "" });
  const [dandoPuntos, setDandoPuntos] = useState(false);

  async function load() {
    setLoading(true);
    setNotFound(false);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setMeId(user?.id ?? null);
    if (user) {
      const { data: yo } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
      setSoyAdmin(!!yo?.is_admin);
    }

    const [{ data: target }, { data: activity }, { data: puntosData }, { data: mejorMesData }, { data: tareasData }, { data: eventosData }] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", targetId).maybeSingle(),
        supabase.rpc("team_activity_summary"),
        supabase.rpc("team_puntos"),
        supabase.rpc("perfil_mejor_mes", { target_id: targetId }),
        supabase.rpc("perfil_tareas_recientes", { target_id: targetId, limite: 8 }),
        supabase
          .from("eventos_equipo")
          .select("*")
          .eq("actor_id", targetId)
          .in("tipo", ["cliente_nuevo", "cliente_calificado"])
          .order("created_at", { ascending: false })
          .limit(8),
      ]);

    const deTareas: ItemActividad[] = (tareasData ?? []).map((t) => {
      const info = actividadInfo(t.tipo);
      return {
        id: `tarea-${t.id}`,
        created_at: t.created_at,
        emoji: info.emoji,
        label: info.corto + (t.cantidad > 1 ? ` × ${t.cantidad}` : ""),
        fechaLabel: fmtFechaHora(t.created_at),
      };
    });
    const deEventos: ItemActividad[] = (eventosData ?? []).map((ev) => ({
      id: `evento-${ev.id}`,
      created_at: ev.created_at,
      emoji: EVENTO_ICON[ev.tipo] ?? "✅",
      label: ev.cuerpo,
      fechaLabel: fmtFechaHora(ev.created_at),
    }));
    setActividad(
      [...deTareas, ...deEventos].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 8),
    );

    if (!target) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setProfile(target);

    if (target.referred_by) {
      const { data: ref } = await supabase.from("profiles").select("*").eq("id", target.referred_by).maybeSingle();
      setReferrer(ref ?? null);
    } else {
      setReferrer(null);
    }

    const fechas = (activity ?? []).filter((a) => a.member_id === targetId).map((a) => a.activity_date);
    setStreak(computeStreak(fechas));
    setMejorRacha(longestStreakInWindow(fechas));

    const miPuntos = (puntosData ?? []).find((p) => p.member_id === targetId);
    setPuntos(miPuntos?.puntos ?? 0);

    const mm = (mejorMesData ?? [])[0];
    setMejorMes(mm ? { label: monthLabel(mm.mes), count: mm.cantidad } : null);

    setLoading(false);
  }

  async function darPuntos(e: React.FormEvent) {
    e.preventDefault();
    const puntos = Math.trunc(Number(ptsForm.puntos));
    if (!profile || !puntos) return;
    setDandoPuntos(true);
    const mensaje = ptsForm.mensaje.trim();
    const { error } = await supabase.rpc("dar_puntos", { target_id: profile.id, p_puntos: puntos, p_mensaje: mensaje });
    setDandoPuntos(false);
    if (error) {
      notify("No pudimos dar los puntos. Probá de nuevo.", "error");
      return;
    }
    const avisar = await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "privado",
        titulo: puntos > 0 ? `⭐ Recibiste +${puntos} puntos` : `Se te descontaron ${Math.abs(puntos)} puntos`,
        cuerpo: mensaje || "Un admin te dio puntos para el ranking.",
        targetIds: [profile.id],
      }),
    }).catch(() => null);
    if (!avisar?.ok) notify("Los puntos se dieron, pero no pudimos enviar el aviso.", "info");
    if (puntos > 0) celebrarPuntosRegalo(profile.id, puntos, mensaje);
    notify(`${puntos > 0 ? "+" : ""}${puntos} puntos para ${profile.nombre} ⭐`);
    setPtsForm({ puntos: "", mensaje: "" });
    load();
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  if (loading) {
    return (
      <section className="animate-in max-w-[560px]">
        <PageSkeleton />
      </section>
    );
  }

  if (notFound || !profile) {
    return (
      <section className="animate-in max-w-[560px]">
        <Link href="/dashboard/equipo" className="mb-4 inline-flex items-center gap-1 text-[13px] font-semibold text-ink-soft">
          <ArrowLeft size={15} /> Volver
        </Link>
        <p className="text-[13px] text-ink-faint">No encontramos ese perfil.</p>
      </section>
    );
  }

  const desbloqueadas = new Set(profile.badges_unlocked ?? []);
  const badges: BadgeDef[] = Object.keys(BADGE_ICONS).map((id) => ({
    id,
    icon: BADGE_ICONS[id],
    label: BADGE_LABELS[id] ?? id,
    unlocked: desbloqueadas.has(id),
  }));
  const cantidadDesbloqueadas = badges.filter((b) => b.unlocked).length;

  const esUnoMismo = meId === profile.id;
  const isOnline = online.some((u) => u.id === profile.id);

  return (
    <section className="animate-in max-w-[560px]">
      <Link href="/dashboard/equipo" className="mb-4 inline-flex items-center gap-1 text-[13px] font-semibold text-ink-soft">
        <ArrowLeft size={15} /> Volver
      </Link>

      <TarjetaInclinable
        className="firma mb-5 overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow)]"
        style={{
          ["--firma-color" as string]: nivelEstilo(nivelForPuntos(puntos).actual)?.color ?? "var(--accent)",
          ["--firma-alto" as string]: altoCordillera(nivelForPuntos(puntos).actual),
          ...(profile.accent_color ? { borderTop: `3px solid ${profile.accent_color}` } : {}),
          ...(nivelEstilo(nivelForPuntos(puntos).actual)
            ? {
                background: `color-mix(in srgb, ${nivelEstilo(nivelForPuntos(puntos).actual)!.color} 7%, var(--surface))`,
              }
            : {}),
        }}
      >
        <div
          className="h-28 w-full sm:h-36"
          style={
            profile.cover_url
              ? { backgroundImage: `url(${profile.cover_url})`, backgroundSize: "cover", backgroundPosition: "center" }
              : { background: nivelEstilo(nivelForPuntos(puntos).actual)?.gradient ?? "var(--brand-gradient)" }
          }
        />

        <div className="p-[18px]">
          <div className="mb-3 flex items-end justify-between gap-3.5">
            <div className="relative -mt-12 flex-none rounded-full ring-4 ring-surface">
              <Avatar nombre={profile.nombre} url={profile.avatar_url} size={72} userId={profile.id} blurUp />
              {isOnline && (
                <span className="punto-en-linea absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-surface bg-success" />
              )}
            </div>
            {esUnoMismo && (
              <Link href="/dashboard/perfil" className="btn-ghost inline-flex items-center gap-1.5">
                <Pencil size={14} strokeWidth={2} /> Editar mi perfil
              </Link>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="truncate text-[16px] font-semibold">{profile.nombre}</span>
            {profile.is_admin && (
              <span className="etiqueta-cinta flex-none bg-accent-soft py-0.5 text-[11px] font-bold uppercase tracking-wide text-accent">
                Admin
              </span>
            )}
          </div>

          <div className={`mt-0.5 flex items-center gap-1.5 text-[12px] font-semibold ${isOnline ? "text-success" : "text-ink-faint"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? "punto-en-linea bg-success" : "bg-ink-faint"}`} />
            {isOnline ? "En línea ahora" : lastSeenLabel(profile.last_seen)}
          </div>

          {profile.bio && <p className="mt-1.5 text-[13px] text-ink-soft">{profile.bio}</p>}

          {profile.instagram && (
            <a
              href={`https://instagram.com/${profile.instagram}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-[12px] font-semibold text-accent"
            >
              @{profile.instagram} →
            </a>
          )}

          <div className="mt-1.5 text-[12px] text-ink-faint">Se unió el {fmtDate(profile.created_at.slice(0, 10))}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-soft">
            <span>Invitado por</span>
            {referrer ? (
              <Link href={`/dashboard/perfil/${referrer.id}`} className="flex items-center gap-1 font-semibold text-ink hover:opacity-70">
                <Avatar nombre={referrer.nombre} url={referrer.avatar_url} size={16} />
                {referrer.nombre}
              </Link>
            ) : (
              <span className="font-semibold text-ink">— nadie, es el líder original</span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span
              className="num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold"
              style={{ background: "var(--gold-soft)", color: "var(--gold)" }}
            >
              ⭐ {puntos.toLocaleString("es-AR")} puntos
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold"
              style={
                nivelEstilo(nivelForPuntos(puntos).actual)
                  ? {
                      background: `color-mix(in srgb, ${nivelEstilo(nivelForPuntos(puntos).actual)!.color} 20%, var(--surface))`,
                    }
                  : undefined
              }
            >
              <NivelEmblem nombre={nivelForPuntos(puntos).actual.nombre} size={16} /> {nivelForPuntos(puntos).actual.nombre}
            </span>
            {mejorMes && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-ink-soft">
                🏆 Mejor mes: {mejorMes.label} ({mejorMes.count})
              </span>
            )}
            {mejorRacha > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-ink-soft">
                🔥 Racha máxima: {mejorRacha} día{mejorRacha === 1 ? "" : "s"}
              </span>
            )}
            {streak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-ink-soft">
                Racha actual: {streak} día{streak === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </div>
      </TarjetaInclinable>

      <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-2 text-[15px] font-semibold">
          Insignias <span className="font-normal text-ink-faint">— {cantidadDesbloqueadas}/{badges.length}</span>
        </h3>
        <Badges badges={badges} size="lg" />
      </div>

      {soyAdmin && (
        <form onSubmit={darPuntos} className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
          <h3 className="mb-0.5 text-[15px] font-semibold">⭐ Dar puntos a {profile.nombre.split(" ")[0]}</h3>
          <p className="mb-3 text-[12px] text-ink-soft">
            Suman al ranking del mes y a su nivel. Le llega una notificación con tu mensaje (usá un número negativo para descontar).
          </p>
          <div className="flex flex-col gap-2.5">
            <input
              required
              type="number"
              step="1"
              className="input"
              placeholder="Puntos (ej: 50)"
              value={ptsForm.puntos}
              onChange={(e) => setPtsForm({ ...ptsForm, puntos: e.target.value })}
            />
            <textarea
              rows={2}
              className="input resize-none"
              placeholder="Mensaje para él/ella (ej: ¡Gran trabajo con el evento!)"
              value={ptsForm.mensaje}
              onChange={(e) => setPtsForm({ ...ptsForm, mensaje: e.target.value })}
            />
            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={dandoPuntos}>
                {dandoPuntos ? "Enviando…" : "Dar puntos"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Última actividad</h3>
        {actividad.length === 0 ? (
          <p className="text-[13px] text-ink-faint">Todavía no hay actividad para mostrar.</p>
        ) : (
          <div className="flex flex-col">
            {actividad.map((a) => (
              <div key={a.id} className="flex items-center gap-2.5 border-t border-line py-2.5 first:border-t-0">
                <span className="flex-none text-[16px]">{a.emoji}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{a.label}</span>
                <span className="flex-none whitespace-nowrap text-[11px] text-ink-faint">{a.fechaLabel}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
