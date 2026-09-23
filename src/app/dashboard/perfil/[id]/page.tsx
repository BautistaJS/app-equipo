"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/database.types";
import NivelEmblem from "@/components/nivel-emblem";
import { nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import { computeStreak, fmtDate, longestStreakInWindow, monthLabel } from "@/lib/utils";
import Avatar from "@/components/avatar";
import Badges, { BadgeDef, BADGE_ICONS, BADGE_LABELS } from "@/components/badges";
import { PageSkeleton } from "@/components/skeleton";
import { ArrowLeft, Pencil } from "lucide-react";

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
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  async function load() {
    setLoading(true);
    setNotFound(false);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setMeId(user?.id ?? null);

    const [{ data: target }, { data: activity }, { data: puntosData }, { data: mejorMesData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", targetId).maybeSingle(),
      supabase.rpc("team_activity_summary"),
      supabase.rpc("team_puntos"),
      supabase.rpc("perfil_mejor_mes", { target_id: targetId }),
    ]);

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

  const badges: BadgeDef[] = (profile.badges_unlocked ?? []).map((id) => ({
    id,
    icon: BADGE_ICONS[id] ?? "🏅",
    label: BADGE_LABELS[id] ?? id,
    unlocked: true,
  }));

  const esUnoMismo = meId === profile.id;

  return (
    <section className="animate-in max-w-[560px]">
      <Link href="/dashboard/equipo" className="mb-4 inline-flex items-center gap-1 text-[13px] font-semibold text-ink-soft">
        <ArrowLeft size={15} /> Volver
      </Link>

      <div
        className="firma mb-5 overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow)]"
        style={{
          ["--firma-color" as string]: nivelEstilo(nivelForPuntos(puntos).actual)?.color ?? "var(--accent)",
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
            <div className="-mt-12 flex-none rounded-full ring-4 ring-surface">
              <Avatar nombre={profile.nombre} url={profile.avatar_url} size={72} userId={profile.id} blurUp />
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
      </div>

      <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <h3 className="mb-1 text-[15px] font-semibold">Insignias</h3>
        {badges.length === 0 ? (
          <p className="text-[13px] text-ink-faint">Todavía no desbloqueó ninguna insignia.</p>
        ) : (
          <Badges badges={badges} size="lg" />
        )}
      </div>
    </section>
  );
}
