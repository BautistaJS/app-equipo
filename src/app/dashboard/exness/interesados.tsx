"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ExnessInteresado } from "@/lib/database.types";
import { fmtDate } from "@/lib/utils";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";
import EmptyState from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";

type Borrador = { nombre: string; email: string; whatsapp: string };
type Vista = "30" | "90" | "sin_depositar";

const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);

/** Personas que se registraron con tu link y todavía no son clientes: les ponés nombre, correo y WhatsApp y los contactás. */
export default function Interesados({ userId }: { userId: string }) {
  const supabase = createClient();
  const notify = useToast();
  const [lista, setLista] = useState<ExnessInteresado[] | null>(null);
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({});
  const [vista, setVista] = useState<Vista>("30");
  const [guardando, setGuardando] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase.rpc("exness_interesados");
    setLista(data ?? []);
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!lista) return <div className={`${CARD} text-[13px] text-ink-faint`}>Cargando…</div>;

  const d30 = lista.filter((p) => (p.registro ?? "") >= hace(30));
  const dep30 = d30.filter((p) => p.ftd).length;
  const mostrados = vista === "90" ? lista : vista === "sin_depositar" ? d30.filter((p) => !p.ftd) : d30;

  const valor = (p: ExnessInteresado): Borrador => borradores[p.client_uid] ?? { nombre: p.nombre ?? "", email: p.email ?? "", whatsapp: p.whatsapp ?? "" };
  const cambiar = (p: ExnessInteresado, parte: Partial<Borrador>) =>
    setBorradores((b) => ({ ...b, [p.client_uid]: { ...valor(p), ...parte } }));
  const sucio = (p: ExnessInteresado) => {
    const v = borradores[p.client_uid];
    return !!v && (v.nombre !== (p.nombre ?? "") || v.email !== (p.email ?? "") || v.whatsapp !== (p.whatsapp ?? ""));
  };

  async function guardar(p: ExnessInteresado) {
    const v = valor(p);
    setGuardando(p.client_uid);
    const { error } = await supabase.from("exness_interesados").upsert({
      client_uid: p.client_uid,
      owner_id: userId,
      nombre: v.nombre.trim() || null,
      email: v.email.trim() || null,
      whatsapp: v.whatsapp.trim() || null,
    });
    setGuardando(null);
    if (error) {
      notify("No pudimos guardar. ¿Corriste la migración 073?", "error");
      return;
    }
    setLista((l) => (l ?? []).map((x) => (x.client_uid === p.client_uid ? { ...x, nombre: v.nombre.trim() || null, email: v.email.trim() || null, whatsapp: v.whatsapp.trim() || null } : x)));
    setBorradores((b) => {
      const resto = { ...b };
      delete resto[p.client_uid];
      return resto;
    });
    notify("Guardado");
  }

  async function pasarACliente(p: ExnessInteresado) {
    const v = valor(p);
    if (!v.nombre.trim() || !p.cuenta) return;
    setGuardando(p.client_uid);
    const { error } = await supabase.from("clientes").insert({
      owner_id: userId,
      nombre: v.nombre.trim(),
      telefono: v.whatsapp.trim() || null,
      email: v.email.trim() || null,
      cuenta: p.cuenta,
      fecha: p.registro,
      calificado: false,
    });
    setGuardando(null);
    if (error) {
      notify("No pudimos pasarlo a clientes. Probá desde Clientes.", "error");
      return;
    }
    notify(`${v.nombre.trim()} ya es cliente y quedó vinculado`);
    load();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={CARD}>
        <h3 className="text-[15px] font-semibold">Se registraron con tu link</h3>
        <p className="mt-1 text-[12px] text-ink-faint">
          Exness no pasa nombre, correo ni teléfono: cargalos acá a mano. Cuando los pasás a clientes quedan vinculados por la cuenta.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            [d30.length, "últimos 30 días"],
            [lista.length, "últimos 90 días"],
            [d30.length ? `${Math.round((dep30 / d30.length) * 100)}%` : "—", "depositó (30 días)"],
          ].map(([n, l]) => (
            <div key={l as string} className="rounded-lg border border-line bg-surface-2 px-2 py-2.5">
              <div className="num text-[20px] font-bold">{n}</div>
              <div className="text-[11px] text-ink-faint">{l}</div>
            </div>
          ))}
        </div>
      </div>

      <div className={CARD}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {(
            [
              ["30", "Últimos 30 días"],
              ["sin_depositar", "Sin depositar"],
              ["90", "Últimos 90 días"],
            ] as [Vista, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setVista(id)}
              className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${vista === id ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-soft"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {mostrados.length === 0 ? (
          <EmptyState variant="people" title="No hay personas nuevas para mostrar" subtitle="Cuando alguien se registre con tu link, aparece acá." />
        ) : (
          <div className="max-h-[70vh] overflow-y-auto">
            {mostrados.map((p) => {
              const v = valor(p);
              const wa = linkWhatsApp(
                v.whatsapp,
                `¡Hola${v.nombre.trim() ? ` ${v.nombre.trim().split(/\s+/)[0]}` : ""}! Vi que te registraste en Exness con mi link. ¿Te ayudo a dar los primeros pasos?`,
              );
              return (
                <div key={p.client_uid} className="border-t border-line py-3 first:border-t-0">
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                    <span className="num text-[13px] font-semibold">{p.cuenta ?? "Sin cuenta de trading todavía"}</span>
                    <span className="text-ink-faint">
                      ID {p.client_uid} · {p.registro ? fmtDate(p.registro) : "—"}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.ftd ? "bg-success-soft text-success" : "bg-surface-2 text-ink-faint"}`}>
                      {p.ftd ? "Depositó" : "Sin depósito"}
                    </span>
                    {p.ftt && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Opera</span>}
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-3">
                    <input value={v.nombre} onChange={(e) => cambiar(p, { nombre: e.target.value })} placeholder="Nombre" aria-label="Nombre" className="input" />
                    <input value={v.email} onChange={(e) => cambiar(p, { email: e.target.value })} placeholder="Correo" type="email" aria-label="Correo" className="input" />
                    <input value={v.whatsapp} onChange={(e) => cambiar(p, { whatsapp: e.target.value })} placeholder="WhatsApp (+54 9 …)" inputMode="tel" aria-label="WhatsApp" className="input" />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {sucio(p) && (
                      <button type="button" onClick={() => guardar(p)} disabled={guardando === p.client_uid} className="btn-primary px-3 py-1.5 text-[12px]">
                        Guardar
                      </button>
                    )}
                    {wa && !sucio(p) && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary px-3 py-1.5 text-[12px]">
                        <MessageCircle size={14} strokeWidth={2.2} /> WhatsApp
                      </a>
                    )}
                    {p.cuenta && v.nombre.trim() && !sucio(p) && (
                      <button type="button" onClick={() => pasarACliente(p)} disabled={guardando === p.client_uid} className="btn-ghost px-3 py-1.5 text-[12px]">
                        Pasar a clientes
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
