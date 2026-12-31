"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ExnessCuentaCliente, ExnessEvento, ExnessSyncEstado } from "@/lib/database.types";
import type { RevolutionCuenta } from "@/lib/revolution";
import { fmtDateTime } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";
import SectionCover from "@/components/section-cover";
import { PageSkeleton } from "@/components/skeleton";
import Avisos from "./avisos";
import Conexion from "./conexion";
import Interesados from "./interesados";
import Quemadas from "./quemadas";
import Equipo from "./equipo";
import Falta from "./falta";
import Ranking from "./ranking";
import Revisar from "./revisar";
import Reactivar from "./reactivar";
import Reporte from "./reporte";
import Revolution, { type EstadoRevolution } from "./revolution";
import Vinculados from "./vinculados";

/** Lee todo el corte: Supabase devuelve como máximo 1000 filas por pedido. */
async function leerCorte(supabase: ReturnType<typeof createClient>, ownerId: string) {
  const filas: RevolutionCuenta[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data } = await supabase.from("revolution_cuentas").select("*").eq("owner_id", ownerId).order("cuenta").range(desde, desde + 999);
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return { data: filas };
  }
}

async function leerMisCuentas(supabase: ReturnType<typeof createClient>) {
  const filas: ExnessCuentaCliente[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data } = await supabase.rpc("exness_mis_cuentas").range(desde, desde + 999);
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return { data: filas };
  }
}

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

type Tab = "avisos" | "reporte" | "reactivar" | "revisar" | "interesados" | "ranking" | "falta" | "quemadas" | "revolution" | "equipo" | "clientes";

export default function SincronizacionPage() {
  const supabase = createClient();
  const notify = useToast();
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useState<Tab>("avisos");
  const [userId, setUserId] = useState<string | null>(null);
  const [faltaMigracion, setFaltaMigracion] = useState(false);
  const [estado, setEstado] = useState<ExnessSyncEstado | null>(null);
  const [eventos, setEventos] = useState<ExnessEvento[]>([]);
  const [cuentas, setCuentas] = useState<ExnessCuentaCliente[]>([]);
  const [revolution, setRevolution] = useState<RevolutionCuenta[]>([]);
  const [estadoRevo, setEstadoRevo] = useState<EstadoRevolution | null>(null);
  const [nombres, setNombres] = useState<Map<string, string>>(new Map());
  const [vivos, setVivos] = useState<Map<string, number>>(new Map());
  const [esAdmin, setEsAdmin] = useState(false);
  // El primer administrador usa la clave general; todos los demás (admins incluidos) pueden conectar la suya.
  const [usaClaveGeneral, setUsaClaveGeneral] = useState(true);
  const [miNombre, setMiNombre] = useState("Vos");
  const [sincronizando, setSincronizando] = useState(false);
  // Cambia en cada lectura para que la tarjeta de conexión y "Falta calificar" se vuelvan a leer.
  const [lectura, setLectura] = useState(0);

  async function load(alVolver = false) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    const [{ data: perfil }, { data: est }, { data: ev, error }, { data: ctas }, { data: rev }, { data: cli }, { data: estRevo }, { data: acum }] = await Promise.all([
      supabase.from("profiles").select("is_admin, nombre").eq("id", user.id).maybeSingle(),
      supabase.from("exness_sync_estado").select("*").eq("id", 1).maybeSingle(),
      supabase.from("exness_eventos").select("*").order("created_at", { ascending: false }).limit(200),
      leerMisCuentas(supabase),
      leerCorte(supabase, user.id),
      supabase.from("clientes").select("id, nombre, cuenta").eq("owner_id", user.id).not("cuenta", "is", null).limit(5000),
      supabase.from("revolution_sync_estado").select("*").eq("id", 1).maybeSingle(),
      supabase.rpc("exness_acumulado_cuentas"),
    ]);
    // Si al volver falla la conexión, se deja lo que ya estaba en pantalla.
    if (alVolver && error) return;
    const { data: principal } = await supabase.from("profiles").select("id").eq("is_admin", true).order("created_at").limit(1);
    setUsaClaveGeneral(principal?.[0]?.id === user.id);
    setEstadoRevo(estRevo ?? null);
    setVivos(new Map((acum ?? []).map((a) => [a.cuenta, Number(a.reward_usd)])));
    setEsAdmin(!!perfil?.is_admin);
    if (perfil?.nombre) setMiNombre(perfil.nombre);
    setFaltaMigracion(!!error && /exness_eventos/.test(error.message));
    setEstado(est ?? null);
    setEventos(ev ?? []);
    setCuentas(ctas ?? []);
    setRevolution(rev ?? []);
    setNombres(new Map((cli ?? []).filter((c) => c.cuenta?.trim()).map((c) => [c.cuenta!.trim(), c.nombre])));
    setLectura((n) => n + 1);
    setCargando(false);
  }

  useEffect(() => {
    // Los avisos de Equipo abren directo esa pestaña (?tab=equipo).
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "reporte" || t === "reactivar" || t === "revisar" || t === "equipo" || t === "revolution" || t === "ranking" || t === "falta" || t === "quemadas" || t === "interesados" || t === "clientes") setTab(t);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La pestaña puede quedar abierta horas (o volver de una suspensión): se vuelve a leer al regresar y cada 5 minutos.
  useEffect(() => {
    const actualizar = () => {
      if (document.visibilityState === "visible") load(true);
    };
    document.addEventListener("visibilitychange", actualizar);
    window.addEventListener("focus", actualizar);
    const reloj = setInterval(actualizar, 5 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", actualizar);
      window.removeEventListener("focus", actualizar);
      clearInterval(reloj);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sincronizar() {
    setSincronizando(true);
    try {
      const res = await fetch("/api/exness/sync", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) notify(json.error ?? "No se pudo sincronizar.", "error");
      else notify(`Listo: ${json.cuentas} cuentas revisadas, ${json.avisos} aviso${json.avisos === 1 ? "" : "s"}.`);
    } catch {
      notify("No se pudo sincronizar. Revisá tu conexión.", "error");
    }
    await load();
    setSincronizando(false);
  }

  if (cargando) return <PageSkeleton />;

  const tabs: [Tab, string][] = [
    ["avisos", "Avisos"],
    ...(esAdmin ? ([["reporte", "Reporte"]] as [Tab, string][]) : []),
    ...(esAdmin ? ([["interesados", "Interesados"]] as [Tab, string][]) : []),
    ["reactivar", "Reactivar"],
    ["revisar", "Revisar cuenta"],
    ["ranking", "Ranking"],
    ["falta", "Falta calificar"],
    ["quemadas", "Quemadas"],
    ["revolution", "Revolution"],
    ["equipo", "Equipo"],
    ["clientes", "Clientes"],
  ];

  return (
    <section className="animate-in">
      <SectionCover
        Icon={RefreshCw}
        title="Sincronización"
        subtitle={estado?.ultima ? `Exness: última sincronización ${fmtDateTime(estado.ultima)} · ${estado.cuentas ?? 0} cuentas` : "Todavía no se sincronizó"}
        actions={
          esAdmin && (
            <button type="button" onClick={sincronizar} disabled={sincronizando} className="btn-ghost text-[13px]">
              {sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
            </button>
          )
        }
      />

      {faltaMigracion && <div className={`${CARD} mb-4 text-[13px] text-warn`}>Falta activar la sección en la base de datos (migración 066).</div>}
      {estado?.error && esAdmin && (
        <div className={`${CARD} mb-4 text-[13px] text-danger`}>
          <b>La última sincronización falló:</b> {estado.error}
        </div>
      )}

      {!usaClaveGeneral && <Conexion version={lectura} alCambiar={() => load(true)} />}

      <div className="mb-4 flex flex-wrap gap-0.5 self-start rounded-lg bg-surface-2 p-[3px]">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-md px-3 py-1.5 text-[13px] font-semibold ${tab === id ? "bg-surface text-accent shadow-sm" : "text-ink-soft"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "avisos" && <Avisos eventos={eventos} />}
      {tab === "reporte" && esAdmin && <Reporte cuentas={revolution} miNombre={miNombre} />}
      {tab === "interesados" && userId && <Interesados userId={userId} />}
      {tab === "reactivar" && userId && <Reactivar userId={userId} cuentas={cuentas} />}
      {tab === "revisar" && userId && <Revisar userId={userId} />}
      {tab === "ranking" && <Ranking />}
      {tab === "falta" && <Falta version={`${estado?.ultima ?? ""}-${lectura}`} />}
      {tab === "quemadas" && userId && <Quemadas userId={userId} esAdmin={esAdmin} />}
      {tab === "revolution" && userId && <Revolution userId={userId} cuentas={revolution} nombres={nombres} recargar={load} estado={estadoRevo} esAdmin={esAdmin} />}
      {tab === "equipo" && userId && <Equipo userId={userId} cuentas={revolution} miNombre={miNombre} vivos={vivos} />}
      {tab === "clientes" && <Vinculados cuentas={cuentas} />}
    </section>
  );
}
