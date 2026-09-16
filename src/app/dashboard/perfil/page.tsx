"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/database.types";
import { computeStreak, fmtDate, streakBadge } from "@/lib/utils";
import { getExistingPushSubscription, pushSupported, subscribeToPush, unsubscribeFromPush } from "@/lib/push";
import { notifSoundEnabled, playNotifSound, setNotifSoundEnabled } from "@/lib/sound";
import Avatar from "@/components/avatar";
import AvatarUpload from "@/components/avatar-upload";
import LoadingSpinner from "@/components/loading-spinner";
import SectionIntro from "@/components/section-intro";

export default function PerfilPage() {
  const supabase = createClient();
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

    if (pushSupported()) {
      setPushPermission(Notification.permission);
      const sub = await getExistingPushSubscription();
      setPushSubscribed(!!sub);
    } else {
      setPushPermission("unsupported");
    }

    const { data: activity } = await supabase.rpc("team_activity_summary");
    setStreak(computeStreak((activity ?? []).filter((a) => a.member_id === user.id).map((a) => a.activity_date)));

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

  if (loading) {
    return (
      <section className="animate-in">
        <LoadingSpinner />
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
      <div className="mb-6">
        <h2 className="font-display text-[26px] font-semibold">Perfil</h2>
        <div className="mt-1 text-[13px] text-ink-soft">Tus datos, visibles para el resto del equipo</div>
      </div>

      <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <div className="mb-5 flex items-center gap-4">
          <AvatarUpload
            userId={profile.id}
            nombre={profile.nombre}
            url={profile.avatar_url}
            size={64}
            onUploaded={(url) => setProfile((p) => (p ? { ...p, avatar_url: url } : p))}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[16px] font-semibold">{profile.nombre}</span>
              {profile.is_admin && (
                <span className="flex-none rounded-full bg-accent-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-accent">
                  Admin
                </span>
              )}
              {streak > 0 && (
                <span className="flex-none rounded-full bg-warn-soft px-1.5 py-0.5 text-[10px] font-bold text-warn">
                  {streakBadge(streak)} {streak} día{streak === 1 ? "" : "s"} de racha
                </span>
              )}
            </div>
            <div className="text-[12px] text-ink-faint">Se unió el {fmtDate(profile.created_at.slice(0, 10))}</div>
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
          </div>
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
            <textarea
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              rows={3}
              maxLength={280}
              placeholder="Contá algo breve sobre vos…"
              className="input resize-none"
            />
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
                className="mt-1 inline-block text-[11.5px] font-semibold text-accent"
              >
                Ver perfil →
              </a>
            )}
          </Field>
          <div className="mt-1 flex items-center justify-end gap-3">
            {savedOk && <span className="text-[12px] font-semibold text-success">Guardado ✓</span>}
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Notificaciones push</h3>
        <p className="mb-3.5 text-[12.5px] text-ink-soft">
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
        <p className="mb-3.5 text-[12.5px] text-ink-soft">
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
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-soft">{label}</label>
      {children}
    </div>
  );
}
