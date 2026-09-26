"use client";

import DatosExcel from "@/components/datos-excel";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile, TeamPuntosRow } from "@/lib/database.types";
import { computeStreak, currentMonthKey, fmtDate, longestStreakInWindow, monthLabel } from "@/lib/utils";
import NivelEmblem from "@/components/nivel-emblem";
import { altoCordillera, nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import { fireConfetti } from "@/lib/confetti";
import { celebrarRecordPersonal, logInsigniaEvento } from "@/lib/celebrations";
import StreakFlame from "@/components/streak-flame";
import Badges, { BADGE_ICONS, BADGE_LABELS, buildBadges } from "@/components/badges";
import ProgressBar from "@/components/progress-bar";
import { getExistingPushSubscription, pushSupported, subscribeToPush, unsubscribeFromPush } from "@/lib/push";
import { notifSoundEnabled, playNotifSound, setNotifSoundEnabled } from "@/lib/sound";
import Avatar from "@/components/avatar";
import TarjetaInclinable from "@/components/tarjeta-inclinable";
import AvatarUpload from "@/components/avatar-upload";
import CoverUpload from "@/components/cover-upload";
import DesgloseNivel from "@/components/desglose-nivel";
import { PageSkeleton } from "@/components/skeleton";
import SectionIntro from "@/components/section-intro";
import { useToast } from "@/components/toast-provider";
import { Check } from "lucide-react";

// La insignia de "10 clientes" cuenta desde que arrancó este sistema de
// incentivos, no la historia entera del referido.
const BADGE_CLIENTES_DESDE = "2026-09";

// El "récord personal de racha" cuenta desde que arrancó esta función, no
// la actividad de antes — así nadie arranca con un récord imposible de
// superar por datos viejos.
const RACHA_RECORD_DESDE = "2026-09-17";

export default function PerfilPage() {
  const supabase = createClient();
  const notify = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [referrer, setReferrer] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({ nombre: "", bio: "", instagram: "" });
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">("default");
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [streak, setStreak] = useState(0);
  const [badges, setBadges] = useState<ReturnType<typeof buildBadges>>([]);
  const [proximaInsignia, setProximaInsignia] = useState<{ id: string; label: string; icon: string; actual: number; objetivo: number } | null>(
    null,
  );
  const [puntos, setPuntos] = useState(0);
  const [puntosDetalle, setPuntosDetalle] = useState<TeamPuntosRow | null>(null);
  const [mejorMes, setMejorMes] = useState<{ label: string; count: number } | null>(null);
  const [mejorRachaLifetime, setMejorRachaLifetime] = useState(0);
  const [misiones, setMisiones] = useState<{ id: string; label: string; done: boolean }[]>([]);

  const [metaPersonal, setMetaPersonal] = useState({ objetivo: "", objetivo_usd: "", visible: true });
  const [metaPersonalActual, setMetaPersonalActual] = useState(0);
  const [guardandoMetaPersonal, setGuardandoMetaPersonal] = useState(false);
  const [metaPersonalOk, setMetaPersonalOk] = useState(false);

  const ACCENT_PRESETS = ["#0c8558", "#3b6fc4", "#b6812e", "#7c5cc4", "#c2703a", "#c14f74", "#2f9e8f"];

  const [tab, setTab] = useState<"publico" | "stats" | "ajustes">("publico");

  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get("ir") !== "meta") return;
    setTab("stats");
    setTimeout(() => {
      document.getElementById("meta-personal-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("meta-personal-usd-input")?.focus();
    }, 80);
  }, [searchParams]);

  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => {
    setSoundOn(notifSoundEnabled());
  }, []);

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setNotifSoundEnabled(next);
    if (next) playNotifSound();
  }

  async function load() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: me } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    setProfile(me ?? null);
    if (me) {
      setForm({ nombre: me.nombre, bio: me.bio ?? "", instagram: me.instagram ?? "" });
      if (me.referred_by) {
        const { data: ref } = await supabase.from("profiles").select("*").eq("id", me.referred_by).maybeSingle();
        setReferrer(ref ?? null);
      } else {
        setReferrer(null);
      }
    }

    let pushOk = false;
    if (pushSupported()) {
      setPushPermission(Notification.permission);
      const sub = await getExistingPushSubscription();
      pushOk = !!sub;
      setPushSubscribed(pushOk);
    } else {
      setPushPermission("unsupported");
    }

    const mk = currentMonthKey();
    const [y, mNum] = mk.split("-").map(Number);
    const siguienteMes = new Date(y, mNum, 1).toISOString().slice(0, 10);
    const [
      { data: activity },
      { count: totalClientes },
      { count: calificados },
      { data: calificadosMeses },
      { data: metas },
      { data: suenos },
      { data: metaPersonalData },
      { data: ingresosBadge },
      { count: cargadosEsteMes },
      { data: puntosTodos },
    ] = await Promise.all([
      supabase.rpc("team_activity_summary"),
      supabase.from("clientes").select("id", { count: "exact", head: true }).eq("owner_id", user.id),
      supabase
        .from("clientes")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .eq("calificado", true)
        .gte("mes_calificacion", BADGE_CLIENTES_DESDE),
      supabase.from("clientes").select("mes_calificacion").eq("owner_id", user.id).eq("calificado", true),
      supabase.from("metas").select("titulo, monto_objetivo").eq("owner_id", user.id),
      supabase.from("finanzas").select("categoria, monto").eq("owner_id", user.id).eq("tipo", "sueno"),
      supabase.from("metas_personales").select("*").eq("owner_id", user.id).eq("mes", mk).maybeSingle(),
      supabase.from("ingresos").select("monto_ars").eq("owner_id", user.id).gte("mes", BADGE_CLIENTES_DESDE),
      supabase
        .from("clientes")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .gte("fecha", `${mk}-01`)
        .lt("fecha", siguienteMes),
      supabase.rpc("team_puntos"),
    ]);

    const porMes = new Map<string, number>();
    for (const c of calificadosMeses ?? []) {
      if (!c.mes_calificacion) continue;
      porMes.set(c.mes_calificacion, (porMes.get(c.mes_calificacion) ?? 0) + 1);
    }
    const mejorMesEntry = Array.from(porMes.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;
    setMejorMes(mejorMesEntry ? { label: monthLabel(mejorMesEntry[0]), count: mejorMesEntry[1] } : null);
    setMetaPersonalActual(cargadosEsteMes ?? 0);
    setMetaPersonal({
      objetivo: metaPersonalData ? String(metaPersonalData.objetivo) : "",
      objetivo_usd: metaPersonalData?.objetivo_usd ? String(metaPersonalData.objetivo_usd) : "",
      visible: metaPersonalData?.visible ?? true,
    });

    if (metaPersonalData && (cargadosEsteMes ?? 0) >= metaPersonalData.objetivo) {
      const key = `meta_cumplida_${user.id}_${mk}`;
      if (typeof window !== "undefined" && !window.localStorage.getItem(key)) {
        window.localStorage.setItem(key, "1");
        fireConfetti();
      }
    }

    const misFechas = (activity ?? []).filter((a) => a.member_id === user.id).map((a) => a.activity_date);
    setStreak(computeStreak(misFechas));

    const metaCumplida = (metas ?? []).some((m) => {
      const ahorrado = (suenos ?? [])
        .filter((s) => s.categoria === m.titulo)
        .reduce((s, x) => s + Number(x.monto || 0), 0);
      return ahorrado >= m.monto_objetivo;
    });
    const calificadosN = calificados ?? 0;
    const bestStreak = longestStreakInWindow(misFechas);
    setMejorRachaLifetime(bestStreak);

    const perfilCompleto = !!(me?.bio && me?.avatar_url);
    const colorElegido = !!me?.accent_color;
    const misionesList = [
      { id: "primer_cliente_m", label: "Cargá tu primer cliente", done: (totalClientes ?? 0) >= 1 },
      { id: "push_m", label: "Activá las notificaciones push", done: pushOk },
      { id: "perfil_m", label: "Completá tu foto y descripción", done: perfilCompleto },
      { id: "color_m", label: "Elegí tu color de firma", done: colorElegido },
    ];
    setMisiones(misionesList);
    const misionesCumplidas = misionesList.every((m) => m.done);

    const totalIngresoArsBadge = (ingresosBadge ?? []).reduce((s, i) => s + Number(i.monto_ars || 0), 0);

    const nuevasBadges = buildBadges({
      totalClientes: totalClientes ?? 0,
      calificados: calificadosN,
      bestStreak,
      metaCumplida,
      misionesCumplidas,
      totalIngresoArs: totalIngresoArsBadge,
    });
    setBadges(nuevasBadges);

    const miPuntos = (puntosTodos ?? []).find((p) => p.member_id === user.id) ?? null;
    setPuntosDetalle(miPuntos);
    setPuntos(miPuntos?.puntos ?? 0);

    if (typeof window !== "undefined") {
      const nivelActual = nivelForPuntos(miPuntos?.puntos ?? 0).actual.nombre;
      const key = `nivel_visto_${user.id}`;
      const nivelPrevio = window.localStorage.getItem(key);
      if (nivelPrevio && nivelPrevio !== nivelActual) {
        fireConfetti();
      }
      window.localStorage.setItem(key, nivelActual);
    }

    const candidatas = [
      { id: "diez_clientes", actual: calificadosN, objetivo: 10 },
      { id: "veinticinco_clientes", actual: calificadosN, objetivo: 25 },
      { id: "primer_millon", actual: totalIngresoArsBadge, objetivo: 1_000_000 },
      { id: "racha_7", actual: bestStreak, objetivo: 7 },
      { id: "racha_30", actual: bestStreak, objetivo: 30 },
    ].filter((c) => c.actual < c.objetivo);
    const siguiente = candidatas.sort((a, b) => b.actual / b.objetivo - a.actual / a.objetivo)[0] ?? null;
    setProximaInsignia(
      siguiente
        ? { ...siguiente, label: BADGE_LABELS[siguiente.id], icon: BADGE_ICONS[siguiente.id] }
        : null,
    );

    if (me) {
      const yaVistas = new Set(me.badges_unlocked ?? []);
      const reciénDesbloqueadas = nuevasBadges.filter((b) => b.unlocked && !yaVistas.has(b.id));
      if (reciénDesbloqueadas.length > 0) {
        const todasVistas = [...(me.badges_unlocked ?? []), ...reciénDesbloqueadas.map((b) => b.id)];
        await supabase.from("profiles").update({ badges_unlocked: todasVistas }).eq("id", user.id);
        for (const b of reciénDesbloqueadas) {
          const label = BADGE_LABELS[b.id] ?? b.label;
          logInsigniaEvento(me.nombre, b.icon, label);
          fetch("/api/push/notify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              scope: "celebracion",
              titulo: `${b.icon} ¡Nueva insignia desbloqueada!`,
              cuerpo: `${me.nombre} consiguió "${label}" 🎉`,
            }),
          }).catch(() => {});
        }
      }

      const misFechasDesdeRecord = misFechas.filter((d) => d >= RACHA_RECORD_DESDE);
      const streakActual = computeStreak(misFechasDesdeRecord);
      const mejorRachaDesdeRecord = longestStreakInWindow(misFechasDesdeRecord);
      const tuvoRachaAnteriorRota = misFechasDesdeRecord.length > streakActual;
      const yaCelebrado = me.mejor_racha_celebrada ?? 0;

      if (streakActual > 0 && streakActual === mejorRachaDesdeRecord && streakActual > yaCelebrado) {
        await supabase.from("profiles").update({ mejor_racha_celebrada: streakActual }).eq("id", user.id);
        if (tuvoRachaAnteriorRota) {
          celebrarRecordPersonal(me.nombre, streakActual);
        }
      }
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !form.nombre.trim()) return;
    setSaving(true);
    setSavedOk(false);
    await supabase
      .from("profiles")
      .update({
        nombre: form.nombre.trim(),
        bio: form.bio.trim() || null,
        instagram: form.instagram.trim().replace(/^@/, "") || null,
      })
      .eq("id", profile.id);
    setSaving(false);
    setSavedOk(true);
    setTimeout(() => setSavedOk(false), 2500);
    load();
  }

  async function activarPush() {
    if (!profile) return;
    setPushBusy(true);
    const result = await subscribeToPush(supabase, profile.id);
    setPushPermission(result === "unsupported" ? "unsupported" : result);
    setPushSubscribed(result === "granted");
    setPushBusy(false);
  }

  async function desactivarPush() {
    setPushBusy(true);
    await unsubscribeFromPush(supabase);
    setPushSubscribed(false);
    setPushBusy(false);
  }

  async function elegirColor(color: string | null) {
    if (!profile) return;
    setProfile({ ...profile, accent_color: color });
    await supabase.from("profiles").update({ accent_color: color }).eq("id", profile.id);
    notify(color ? "Color de firma actualizado" : "Color de firma quitado");
  }

  async function guardarMetaPersonal(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !metaPersonal.objetivo) return;
    setGuardandoMetaPersonal(true);
    setMetaPersonalOk(false);
    await supabase.from("metas_personales").upsert(
      {
        owner_id: profile.id,
        mes: currentMonthKey(),
        objetivo: Number(metaPersonal.objetivo),
        objetivo_usd: metaPersonal.objetivo_usd ? Number(metaPersonal.objetivo_usd) : null,
        visible: metaPersonal.visible,
      },
      { onConflict: "owner_id,mes" },
    );
    setGuardandoMetaPersonal(false);
    setMetaPersonalOk(true);
    setTimeout(() => setMetaPersonalOk(false), 2500);
  }


  if (loading) {
    return (
      <section className="animate-in">
        <PageSkeleton />
      </section>
    );
  }

  if (!profile) return null;

  return (
    <section className="animate-in max-w-[560px]">
      <SectionIntro
        id="perfil"
        title="Vos, dentro del equipo"
        tips={[
          "Subí una foto y contá algo breve sobre vos — lo ve el resto del equipo.",
          "Activá las notificaciones push para enterarte aunque no tengas la app abierta.",
          "Acá también vas a ver tu racha de días consecutivos de actividad.",
        ]}
      />
      <div className="mb-5">
        <h2 className="font-display text-[26px] font-semibold">Perfil</h2>
        <div className="mt-1 text-[13px] text-ink-soft">Tus datos, visibles para el resto del equipo</div>
      </div>

      <div className="mb-5 flex gap-1 rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]">
        {(
          [
            ["publico", "Perfil público"],
            ["stats", "Estadísticas"],
            ["ajustes", "Ajustes"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`flex-1 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
              tab === id ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-surface-2"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "publico" && (
      <>
      <DesgloseNivel userId={profile.id} />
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
        <CoverUpload
          userId={profile.id}
          url={profile.cover_url}
          fallback={nivelEstilo(nivelForPuntos(puntos).actual)?.gradient}
          onUploaded={(url) => {
            setProfile((p) => (p ? { ...p, cover_url: url } : p));
            notify("Portada actualizada");
          }}
        />

        <div className="p-[18px]">
          <div className="mb-3 flex items-end gap-3.5">
            <div className="-mt-12 flex-none rounded-full ring-4 ring-surface">
              <AvatarUpload
                userId={profile.id}
                nombre={profile.nombre}
                url={profile.avatar_url}
                size={72}
                progreso
                onUploaded={(url) => {
                  setProfile((p) => (p ? { ...p, avatar_url: url } : p));
                  notify("Foto de perfil actualizada");
                }}
              />
            </div>
            <StreakFlame streak={streak} size={40} />
          </div>

          <div className="mb-5">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[16px] font-semibold">{profile.nombre}</span>
              {profile.is_admin && (
                <span className="etiqueta-cinta flex-none bg-accent-soft py-0.5 text-[11px] font-bold uppercase tracking-wide text-accent">
                  Admin
                </span>
              )}
            </div>
            <div className="mt-1 text-[12px] text-ink-faint">Se unió el {fmtDate(profile.created_at.slice(0, 10))}</div>
            <div className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-soft">
              <span>Invitado por</span>
              {referrer ? (
                <span className="flex items-center gap-1 font-semibold text-ink">
                  <Avatar nombre={referrer.nombre} url={referrer.avatar_url} size={16} />
                  {referrer.nombre}
                </span>
              ) : (
                <span className="font-semibold text-ink">— nadie, sos el líder original</span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span
                className="num inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold"
                style={{ background: "var(--gold-soft)", color: "var(--gold)" }}
                title="Suma clientes calificados, días activos, invitados aportados e insignias — nunca baja"
              >
                ⭐ {puntos.toLocaleString("es-AR")} puntos
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-ink-soft"
                style={
                  nivelEstilo(nivelForPuntos(puntos).actual)
                    ? {
                        background: `color-mix(in srgb, ${nivelEstilo(nivelForPuntos(puntos).actual)!.color} 20%, var(--surface))`,
                        color: "var(--ink)",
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
              {mejorRachaLifetime > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-ink-soft">
                  🔥 Racha máxima: {mejorRachaLifetime} día{mejorRachaLifetime === 1 ? "" : "s"}
                </span>
              )}
            </div>

            {badges.some((b) => b.unlocked) && (
              <div className="mt-3.5">
                <Badges badges={badges.filter((b) => b.unlocked)} size="lg" />
              </div>
            )}
          </div>

          <form onSubmit={handleSave} className="flex flex-col gap-3">
          <Field label="Nombre">
            <input
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              required
              className="input"
            />
          </Field>
          <Field label="Descripción breve">
            <div className="relative">
              <textarea
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                rows={3}
                maxLength={280}
                placeholder="Contá algo breve sobre vos…"
                className="input resize-none pr-8"
              />
              <span
                className="contador-caracteres absolute right-2 top-2"
                title={`${form.bio.length}/280 caracteres`}
              >
                <span
                  className="contador-caracteres-anillo"
                  style={{
                    background: `conic-gradient(${form.bio.length >= 280 ? "var(--danger)" : "var(--accent)"} ${Math.round((form.bio.length / 280) * 100)}%, var(--line) ${Math.round((form.bio.length / 280) * 100)}% 100%)`,
                  }}
                />
              </span>
            </div>
          </Field>
          <Field label="Instagram">
            <div className="flex items-center gap-2">
              <span className="flex-none text-[13px] text-ink-faint">instagram.com/</span>
              <input
                value={form.instagram}
                onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                placeholder="tu.usuario"
                className="input"
              />
            </div>
            {form.instagram.trim() && (
              <a
                href={`https://instagram.com/${form.instagram.trim().replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="link-draw mt-1 inline-block text-[12px] font-semibold text-accent"
              >
                Ver perfil →
              </a>
            )}
          </Field>
          <Field label="Tu color — tu firma en la app">
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => elegirColor(c)}
                  title={c}
                  className="h-7 w-7 flex-none rounded-full"
                  style={{
                    background: c,
                    boxShadow: profile.accent_color === c ? "0 0 0 2px var(--surface), 0 0 0 4px var(--ink)" : undefined,
                  }}
                />
              ))}
              {profile.accent_color && (
                <button type="button" onClick={() => elegirColor(null)} className="text-[12px] font-semibold text-ink-faint">
                  Quitar
                </button>
              )}
            </div>
          </Field>
          <div className="mt-1 flex items-center justify-end gap-3">
            {savedOk && <span className="text-[12px] font-semibold text-success">Guardado ✓</span>}
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
          </form>
        </div>
      </TarjetaInclinable>
      </>
      )}

      {tab === "stats" && (
      <>
      <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">🎮 Puntos</h3>
        <p className="mb-3.5 text-[13px] text-ink-soft">
          Cómo se ganan y de dónde sale tu número — nunca baja, solo suma.
        </p>

        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 p-3.5">
          <div className="flex items-center gap-2">
            <NivelEmblem nombre={nivelForPuntos(puntos).actual.nombre} size={34} />
            <div>
              <div className="text-[13px] font-semibold">{nivelForPuntos(puntos).actual.nombre}</div>
              <div className="text-[11px] text-ink-faint">{puntos.toLocaleString("es-AR")} puntos</div>
            </div>
          </div>
          {nivelForPuntos(puntos).siguiente && (
            <div className="w-[130px] flex-none">
              <div className="mb-1 text-right text-[11px] text-ink-faint">
                {puntos.toLocaleString("es-AR")}/{nivelForPuntos(puntos).siguiente!.min.toLocaleString("es-AR")} para{" "}
                {nivelForPuntos(puntos).siguiente!.nombre}
              </div>
              <ProgressBar
                pct={Math.min(
                  100,
                  Math.round(
                    ((puntos - nivelForPuntos(puntos).actual.min) /
                      (nivelForPuntos(puntos).siguiente!.min - nivelForPuntos(puntos).actual.min)) *
                      100,
                  ),
                )}
              />
            </div>
          )}
        </div>

        {puntosDetalle && (
          <div className="mb-4 flex flex-col gap-1.5 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-ink-soft">
                Clientes calificados: <span className="num font-semibold text-ink">{puntosDetalle.calificados}</span> × 10
              </span>
              <span className="num font-semibold">{puntosDetalle.calificados * 10}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-soft">
                Días activos: <span className="num font-semibold text-ink">{puntosDetalle.dias_activos}</span> × 2
                {puntosDetalle.multiplicador > 1 && ` × ${puntosDetalle.multiplicador}`}
              </span>
              <span className="num font-semibold">
                {Math.round(puntosDetalle.dias_activos * 2 * puntosDetalle.multiplicador)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-soft">
                Días combo (2+ tipos el mismo día): <span className="num font-semibold text-ink">{puntosDetalle.dias_combo}</span> × 5
              </span>
              <span className="num font-semibold">{puntosDetalle.dias_combo * 5}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-soft">
                Invitados aportados: <span className="num font-semibold text-ink">{puntosDetalle.invitados}</span> × 3
              </span>
              <span className="num font-semibold">{puntosDetalle.invitados * 3}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-soft">
                Insignias: <span className="num font-semibold text-ink">{puntosDetalle.insignias}</span> × 25
              </span>
              <span className="num font-semibold">{puntosDetalle.insignias * 25}</span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-line pt-1.5 font-bold">
              <span>Total</span>
              <span className="num text-accent">{puntos.toLocaleString("es-AR")}</span>
            </div>
          </div>
        )}

        <div className="border-t border-line pt-3.5">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Reglas</p>
          <ul className="flex flex-col gap-1 text-[12px] text-ink-soft">
            <li>• Cliente calificado = 10 puntos</li>
            <li>• Día con actividad (cliente, finanza, ingreso o invitado) = 2 puntos</li>
            <li>• Multiplicador permanente por tu mejor racha: ×1.5 desde 7 días, ×2 desde 30 días</li>
            <li>• Día combo (cargaste 2 o más tipos de dato el mismo día) = +5 puntos extra</li>
            <li>• Invitado a presentación aportado = 3 puntos</li>
            <li>• Insignia desbloqueada = 25 puntos</li>
          </ul>
        </div>
      </div>

      {misiones.length > 0 && !misiones.every((m) => m.done) && (
        <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
          <h3 className="mb-1 text-[15px] font-semibold">🚀 Primeros pasos</h3>
          <p className="mb-3.5 text-[13px] text-ink-soft">
            Completá esto y desbloqueás una insignia — {misiones.filter((m) => m.done).length}/{misiones.length}
          </p>
          <ProgressBar
            pct={Math.round((misiones.filter((m) => m.done).length / misiones.length) * 100)}
          />
          <div className="mt-3.5 flex flex-col gap-2">
            {misiones.map((m) => (
              <div key={m.id} className="flex items-center gap-2 text-[13px]">
                <span
                  className={`flex h-5 w-5 flex-none items-center justify-center rounded-full ${
                    m.done ? "bg-success text-white" : "border border-line"
                  }`}
                >
                  {m.done && <Check size={12} strokeWidth={3} />}
                </span>
                <span className={m.done ? "text-ink-faint line-through" : "text-ink"}>{m.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Insignias</h3>
        <p className="mb-3.5 text-[13px] text-ink-soft">Logros que vas desbloqueando — no se pierden si tu racha se corta.</p>
        <Badges badges={badges} />
        {proximaInsignia && (
          <div className="mt-4 border-t border-line pt-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[13px]">
              <span className="font-semibold">
                {proximaInsignia.icon} Próxima: {proximaInsignia.label}
              </span>
              <span className="num text-ink-soft">
                {proximaInsignia.actual}/{proximaInsignia.objetivo}
              </span>
            </div>
            <ProgressBar pct={Math.round((proximaInsignia.actual / proximaInsignia.objetivo) * 100)} />
          </div>
        )}
      </div>

      <div id="meta-personal-form" className="mb-5 scroll-mt-20 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">🎯 Meta personal del mes</h3>
        <p className="mb-3.5 text-[13px] text-ink-soft">
          Ponete un objetivo de afiliaciones (clientes nuevos cargados) y, si querés, uno en dólares de comisión a
          cobrar — ese lo ves con su barra de progreso en el Resumen. Si lo hacés visible, el equipo lo ve en Equipo.
        </p>
        {metaPersonal.objetivo && (
          <div className="mb-3.5">
            <div className="mb-1.5 flex items-center justify-between text-[13px]">
              <span className="font-semibold">
                {metaPersonalActual} de {metaPersonal.objetivo} afiliaciones
              </span>
              <span className="num text-ink-soft">
                {Math.min(100, Math.round((metaPersonalActual / Number(metaPersonal.objetivo)) * 100))}%
              </span>
            </div>
            <ProgressBar pct={Math.min(100, Math.round((metaPersonalActual / Number(metaPersonal.objetivo)) * 100))} />
          </div>
        )}
        <form onSubmit={guardarMetaPersonal} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <Field label="Objetivo (afiliaciones del mes)">
              <input
                type="number"
                min={1}
                value={metaPersonal.objetivo}
                onChange={(e) => setMetaPersonal({ ...metaPersonal, objetivo: e.target.value })}
                className="input w-[110px]"
                placeholder="Ej: 5"
              />
            </Field>
            <button
              type="button"
              onClick={() => setMetaPersonal({ ...metaPersonal, visible: !metaPersonal.visible })}
              className={`h-9 rounded-lg border px-3 text-[12px] font-semibold ${
                metaPersonal.visible ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft"
              }`}
            >
              {metaPersonal.visible ? "👁️ Visible al equipo" : "🙈 Solo para vos"}
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2.5 border-t border-line pt-3">
            <Field label="Objetivo en USD del mes (opcional)">
              <input
                id="meta-personal-usd-input"
                type="number"
                min={1}
                value={metaPersonal.objetivo_usd}
                onChange={(e) => setMetaPersonal({ ...metaPersonal, objetivo_usd: e.target.value })}
                className="input w-[130px]"
                placeholder="Ej: 3000"
              />
            </Field>
            <span className="pb-2 text-[12px] text-ink-faint">Contra tus ingresos del mes (spread + CPA) — se ve en el Resumen.</span>
          </div>
          <div className="flex items-center justify-end gap-2.5">
            {metaPersonalOk && <span className="text-[12px] font-semibold text-success">Guardado ✓</span>}
            <button type="submit" className="btn-primary" disabled={guardandoMetaPersonal}>
              {guardandoMetaPersonal ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
      </>
      )}

      {tab === "ajustes" && (
      <>
      <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Notificaciones push</h3>
        <p className="mb-3.5 text-[13px] text-ink-soft">
          Recibí avisos (clientes viejos, mensajes del equipo) aunque no tengas la app abierta.
        </p>

        {pushPermission === "unsupported" ? (
          <p className="text-[13px] text-ink-faint">Tu navegador no soporta notificaciones push.</p>
        ) : pushPermission === "denied" ? (
          <p className="text-[13px]" style={{ color: "var(--warn)" }}>
            Bloqueaste las notificaciones del navegador para este sitio — para activarlas, habilitalas
            desde la configuración del sitio en tu navegador.
          </p>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-line px-3.5 py-2.5">
            <span className="text-[13px]">
              {pushSubscribed ? (
                <span className="font-semibold text-success">Activadas en este dispositivo</span>
              ) : (
                <span className="text-ink-soft">Desactivadas en este dispositivo</span>
              )}
            </span>
            <button
              onClick={pushSubscribed ? desactivarPush : activarPush}
              disabled={pushBusy}
              className={pushSubscribed ? "btn-ghost" : "btn-primary"}
            >
              {pushBusy ? "…" : pushSubscribed ? "Desactivar" : "Activar"}
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Sonido de notificaciones</h3>
        <p className="mb-3.5 text-[13px] text-ink-soft">
          Un sonido corto cuando te llega un aviso mientras tenés la app abierta en este dispositivo.
        </p>
        <div className="flex items-center justify-between rounded-lg border border-line px-3.5 py-2.5">
          <span className="text-[13px]">
            {soundOn ? (
              <span className="font-semibold text-success">Activado</span>
            ) : (
              <span className="text-ink-soft">Silenciado</span>
            )}
          </span>
          <button onClick={toggleSound} className={soundOn ? "btn-ghost" : "btn-primary"}>
            {soundOn ? "Silenciar" : "Activar"}
          </button>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">🔥 Aviso de racha en riesgo</h3>
        <p className="text-[13px] text-ink-soft">
          Si tenías racha activa y a las 22hs todavía no cargaste nada hoy, te llega un push automático — no hace
          falta activar nada.
        </p>
      </div>

      {profile && <DatosExcel userId={profile.id} />}
      </>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}
