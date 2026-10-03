"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { TeamPuntosMesRow } from "@/lib/database.types";
import { nivelEstilo, nivelForPuntos } from "@/lib/niveles";
import { useMiId } from "@/components/niveles-context";
import { currentMonthKey, monthLabel } from "@/lib/utils";
import Podio from "@/components/podio";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import NivelEmblem from "@/components/nivel-emblem";
import { useToast } from "@/components/toast-provider";
import { Trophy, ChevronLeft, ChevronRight } from "lucide-react";

const VENTANA_RAFAGA_MS = 10 * 60 * 1000;

/** Suma/resta `delta` meses a una clave YYYY-MM, para navegar el ranking de meses anteriores. */
function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Encadena timestamps consecutivos separados por menos de `VENTANA_RAFAGA_MS`
 * y devuelve el tamaño de la cadena más larga (y cuándo arrancó) — una forma
 * simple de detectar "cargó todo de una sentada" en vez de a lo largo del día. */
function detectarRafaga(timestamps: number[]): { max: number; inicio: number | null } {
  if (timestamps.length === 0) return { max: 0, inicio: null };
  const sorted = [...timestamps].sort((a, b) => a - b);
  let max = 1;
  let count = 1;
  let start = sorted[0];
  let maxStart = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] <= VENTANA_RAFAGA_MS) {
      count++;
    } else {
      count = 1;
      start = sorted[i];
    }
    if (count > max) {
      max = count;
      maxStart = start;
    }
  }
  return { max, inicio: max >= 2 ? maxStart : null };
}

type AuditoriaFila = { member_id: string; nombre: string; total: number; max: number; inicioLabel: string | null };

/**
 * Ranking general del equipo: no es el semanal por categoría (ese arranca de
 * cero cada lunes) — este suma TODO lo que da puntos (calificados, constancia,
 * combos, invitados) pero arranca de cero cada MES. El top 3 puede tener
 * premio, definido por un admin.
 */
export default function RankingGeneral({ isAdmin }: { isAdmin: boolean }) {
  const supabase = createClient();
  const notify = useToast();
  const mesActual = currentMonthKey();
  const [mk, setMk] = useState(mesActual);
  const viendoActual = mk === mesActual;
  const meId = useMiId();
  const [puntos, setPuntos] = useState<TeamPuntosMesRow[]>([]);
  const [miCambio, setMiCambio] = useState(0);
  const [nivelPuntos, setNivelPuntos] = useState<Record<string, number>>({});
  const [premios, setPremios] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState<Record<number, string>>({ 1: "", 2: "", 3: "" });
  const [guardando, setGuardando] = useState(false);
  const [auditando, setAuditando] = useState(false);
  const [auditoria, setAuditoria] = useState<AuditoriaFila[] | null>(null);
  const [cargandoAuditoria, setCargandoAuditoria] = useState(false);

  async function load() {
    const [{ data: puntosData }, { data: premiosData }, { data: nivelData }] = await Promise.all([
      supabase.rpc("team_puntos_mes", { target_month: mk }),
      supabase.from("premios_podio").select("*"),
      supabase.rpc("team_puntos"),
    ]);
    setPuntos(puntosData ?? []);
    setNivelPuntos(Object.fromEntries((nivelData ?? []).map((r) => [r.member_id, r.puntos])));
    const mapa = Object.fromEntries((premiosData ?? []).map((p) => [p.puesto, p.premio ?? ""]));
    setPremios(mapa);
    setForm({ 1: mapa[1] ?? "", 2: mapa[2] ?? "", 3: mapa[3] ?? "" });
    setLoading(false);
  }

  useEffect(() => {
    setLoading(true);
    setAuditando(false);
    setAuditoria(null);
    setEditando(false);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mk]);

  // Flecha de cambio de puesto (ver Podio) desde la última vez que viste el
  // ranking este mes — se guarda por mes porque el ranking arranca de cero cada uno.
  useEffect(() => {
    if (!meId || puntos.length === 0 || !viendoActual) return;
    const miIndex = puntos.findIndex((p) => p.member_id === meId);
    if (miIndex === -1) return;
    const puestoActual = miIndex + 1;
    const clave = `ranking_puesto_${mk}_${meId}`;
    try {
      const previoStr = localStorage.getItem(clave);
      localStorage.setItem(clave, String(puestoActual));
      if (previoStr != null) {
        const previo = Number(previoStr);
        if (previo !== puestoActual) setMiCambio(previo - puestoActual);
      }
    } catch {
      // Si localStorage falla, simplemente no se muestra la flecha.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puntos, meId]);

  async function guardarPremios(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id ?? null;
    const filas = [1, 2, 3].map((puesto) => ({
      puesto: puesto as 1 | 2 | 3,
      premio: form[puesto]?.trim() || null,
      updated_by: uid,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("premios_podio").upsert(filas, { onConflict: "puesto" });
    setGuardando(false);
    if (error) {
      notify("No pudimos guardar los premios. Probá de nuevo.", "error");
      return;
    }
    notify("Premios actualizados 🎁");
    setEditando(false);
    load();
  }

  async function toggleAuditoria() {
    if (auditando) {
      setAuditando(false);
      return;
    }
    setAuditando(true);
    if (auditoria) return;
    setCargandoAuditoria(true);
    const top3 = puntos.slice(0, 3).filter((r) => r.puntos > 0);
    const resultados = await Promise.all(
      top3.map(async (r) => {
        const { data } = await supabase.rpc("admin_tareas_mes", { target_id: r.member_id, target_month: mk });
        const timestamps = (data ?? []).map((t) => new Date(t.created_at).getTime());
        const { max, inicio } = detectarRafaga(timestamps);
        return {
          member_id: r.member_id,
          nombre: r.nombre,
          total: (data ?? []).length,
          max,
          inicioLabel: inicio
            ? new Date(inicio).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
            : null,
        };
      }),
    );
    setAuditoria(resultados);
    setCargandoAuditoria(false);
  }

  if (loading) return null;
  const sinActividad = puntos.every((p) => p.puntos === 0);
  // Recién arrancó el mes actual y todavía no hay actividad: no vale la pena
  // mostrar la tarjeta vacía por defecto. Si ya navegaste a otro mes (viendoActual
  // es false), sí se muestra aunque esté vacío, para no esconder la navegación.
  if (viendoActual && sinActividad) return null;

  const premiosArr = [premios[1], premios[2], premios[3]];

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface shadow-[var(--shadow)]">
      <div className="flex items-center justify-between gap-2 border-b border-line p-[18px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMk((m) => shiftMonth(m, -1))}
            className="icon-btn flex-none"
            aria-label="Mes anterior"
            title="Mes anterior"
          >
            <ChevronLeft size={15} strokeWidth={2} />
          </button>
          <h3 className="flex items-center gap-1.5 text-[15px] font-semibold">
            <Trophy size={15} strokeWidth={2} /> Ranking {viendoActual ? "del mes" : "de"}
            <span className="font-normal text-ink-faint">— {monthLabel(mk)}</span>
          </h3>
          <button
            type="button"
            onClick={() => setMk((m) => shiftMonth(m, 1))}
            disabled={viendoActual}
            className="icon-btn flex-none disabled:opacity-30"
            aria-label="Mes siguiente"
            title="Mes siguiente"
          >
            <ChevronRight size={15} strokeWidth={2} />
          </button>
        </div>
        {isAdmin && (
          <div className="flex flex-none items-center gap-3">
            <button type="button" onClick={toggleAuditoria} className="text-[12px] font-semibold text-accent">
              {auditando ? "Cerrar" : "🔍 Auditoría"}
            </button>
            {viendoActual && (
              <button type="button" onClick={() => setEditando((v) => !v)} className="text-[12px] font-semibold text-accent">
                {editando ? "Cancelar" : "🎁 Premios"}
              </button>
            )}
          </div>
        )}
      </div>
      {!viendoActual && (
        <p className="border-b border-line bg-surface-2 px-[18px] py-2 text-[11px] text-ink-soft">
          Viendo el resultado final de {monthLabel(mk)} — así quedó cuando terminó el mes, para repartir los premios.
        </p>
      )}
      {sinActividad && (
        <p className="px-[18px] py-6 text-center text-[13px] text-ink-faint">Sin actividad registrada ese mes.</p>
      )}

      {auditando && (
        <div className="border-b border-line p-[18px]">
          <p className="mb-2.5 text-[12px] text-ink-soft">
            Cuántas tareas cargó cada uno del top 3 este mes, y si hubo una ráfaga (3 o más tareas en menos de 10
            minutos) que valga la pena revisar antes de entregar el premio.
          </p>
          {cargandoAuditoria ? (
            <p className="text-[13px] text-ink-faint">Revisando…</p>
          ) : (
            <div className="flex flex-col gap-2">
              {(auditoria ?? []).map((a) => (
                <ProfileLink
                  key={a.member_id}
                  id={a.member_id}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] ${
                    a.max >= 3 ? "border-warn bg-warn-soft" : "border-line bg-surface-2"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate font-semibold">{a.nombre}</span>
                  <span className="flex-none text-ink-faint">{a.total} tarea{a.total === 1 ? "" : "s"}</span>
                  {a.max >= 3 ? (
                    <span className="flex-none font-semibold text-warn">
                      ⚠️ {a.max} juntas — {a.inicioLabel}
                    </span>
                  ) : (
                    <span className="flex-none text-success">✅ repartidas</span>
                  )}
                </ProfileLink>
              ))}
            </div>
          )}
        </div>
      )}

      {editando && (
        <form onSubmit={guardarPremios} className="flex flex-wrap items-end gap-2.5 border-b border-line p-[18px]">
          {[1, 2, 3].map((puesto) => (
            <div key={puesto} className="flex min-w-[140px] flex-1 flex-col gap-1.5">
              <label className="text-[12px] font-semibold uppercase tracking-wide text-ink-soft">
                {puesto === 1 ? "🥇 1er puesto" : puesto === 2 ? "🥈 2do puesto" : "🥉 3er puesto"}
              </label>
              <input
                className="input"
                placeholder="Ej: Cena de equipo"
                value={form[puesto] ?? ""}
                onChange={(e) => setForm({ ...form, [puesto]: e.target.value })}
              />
            </div>
          ))}
          <button type="submit" disabled={guardando} className="btn-primary">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </form>
      )}

      {!sinActividad && (
      <>
      <Podio
        items={puntos.map((r) => ({
          ...r,
          nivelPuntos: nivelPuntos[r.member_id] ?? r.puntos,
          cambio: r.member_id === meId ? miCambio : undefined,
        }))}
        premios={premiosArr}
      />
      <div className="flex flex-col">
        {puntos
          .slice(3)
          .filter((r) => r.puntos > 0)
          .map((r, idx) => {
            const i = idx + 3;
            const nivelReal = nivelForPuntos(nivelPuntos[r.member_id] ?? r.puntos).actual;
            const est = nivelEstilo(nivelReal);
            return (
              <div
                key={r.member_id}
                className="flex items-center gap-2.5 border-t border-line px-[18px] py-2.5 first:border-t-0"
                style={
                  est
                    ? { background: `color-mix(in srgb, ${est.color} 7%, transparent)`, boxShadow: `inset 3px 0 0 ${est.color}` }
                    : undefined
                }
              >
                <span className="w-6 flex-none text-center text-[15px]">{i + 1}</span>
                <ProfileLink id={r.member_id} className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar nombre={r.nombre} url={r.avatar_url} size={24} />
                  <span className="truncate text-[13px] font-semibold">{r.nombre}</span>
                  <span className="flex-none" title={nivelReal.nombre}>
                    <NivelEmblem nombre={nivelReal.nombre} size={18} />
                  </span>
                </ProfileLink>
                <span className="flex flex-none items-center gap-1">
                  <span className="flex flex-col items-end leading-tight">
                    <span className="num text-[13px] font-bold" style={{ color: "var(--gold)" }}>
                      ⭐ {r.puntos.toLocaleString("es-AR")}
                    </span>
                    <span className="num text-[10.5px] text-ink-faint">
                      {r.member_id === meId
                        ? `a ${(puntos[i - 1].puntos - r.puntos).toLocaleString("es-AR")} del puesto ${i}`
                        : `−${(puntos[0].puntos - r.puntos).toLocaleString("es-AR")} del líder`}
                    </span>
                  </span>
                  {r.member_id === meId && !!miCambio && (
                    <span
                      className={`text-[11px] font-bold ${miCambio > 0 ? "text-success" : "text-danger"}`}
                      title={miCambio > 0 ? `Subiste ${miCambio} puesto${miCambio === 1 ? "" : "s"}` : `Bajaste ${-miCambio} puesto${miCambio === -1 ? "" : "s"}`}
                    >
                      {miCambio > 0 ? "▲" : "▼"}
                      {Math.abs(miCambio)}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
      </div>
      <p className="border-t border-line px-[18px] py-2.5 text-[11px] leading-relaxed text-ink-faint">
        Arranca de cero cada mes · +15 cliente nuevo · +10 calificar un cliente · +2 por día activo (más con racha) ·
        +5 combinar cargas el mismo día · +3 por invitado · +3 por tarea del plan de hoy · +1 por aporte a una meta
        puntual · +50 por cumplir una meta personal.
      </p>
      </>
      )}
    </div>
  );
}
