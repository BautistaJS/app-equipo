"use client";

import { useEffect, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DIAS_SIN_CLIENTES, ORIGEN_EQUIPO, cercaDeCalificar, esFalsa, situacion, sinTraerClientes, type RevolutionCuenta } from "@/lib/revolution";
import { fmtDate } from "@/lib/utils";
import { linkWhatsApp } from "@/lib/whatsapp";
import { useToast } from "@/components/toast-provider";
import EmptyState from "@/components/empty-state";

const CARD = "rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]";
const money = (n: number) => "US$" + n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const entero = (n: number) => "US$" + n.toLocaleString("es-AR", { maximumFractionDigits: 0 });
const primerNombre = (n: string) => n.trim().split(/\s+/)[0];

type Cerca = { c: RevolutionCuenta; progreso: number; meta: number };
type Grupo = { partner: string; cuentas: RevolutionCuenta[]; falsas: number; pendientes: number; cerca: Cerca[] };

export function mensajeCerca(partner: string, filas: Cerca[]) {
  const lineas = filas.map(({ c, progreso, meta }) => `• Cuenta ${c.cuenta}: lleva ${money(progreso)} de US$${meta}, le faltan ${money(meta - progreso)}`);
  const uno = filas.length === 1;
  return `Hola ${primerNombre(partner)}! 👋 Tenés ${uno ? "un cliente muy cerca" : `${filas.length} clientes muy cerca`} de calificar:\n${lineas.join("\n")}\nCon un par de operaciones más ya ${uno ? "califica" : "califican"}. ¿${uno ? "Le" : "Les"} escribís? 💪`;
}

export function mensajeSinClientes(partner: string, dias: number, ultimo: string) {
  return `Hola ${primerNombre(partner)}! 👋 Hace ${dias} días que no sumás un cliente nuevo (el último fue el ${fmtDate(ultimo)}).\n¿Cómo venís? Si querés armamos algo juntos para volver a sumar. 💪`;
}

/** Tu red: quién está cerca de calificar, quién no fondea hace más de 20 días y el mensaje listo para mandarle a cada partner. */
export default function Equipo({ userId, cuentas, miNombre, vivos }: { userId: string; cuentas: RevolutionCuenta[]; miNombre: string; vivos: Map<string, number> }) {
  const supabase = createClient();
  const notify = useToast();
  const [telefonos, setTelefonos] = useState<Record<string, string>>({});
  const [borrador, setBorrador] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase
      .from("partner_contactos")
      .select("partner, whatsapp")
      .eq("owner_id", userId)
      .then(({ data }) => setTelefonos(Object.fromEntries((data ?? []).map((p) => [p.partner, p.whatsapp ?? ""]))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Tus cuentas van con tu nombre, igual que las de cada partner.
  const mapa = new Map<string, Grupo>();
  for (const c of cuentas.filter((x) => x.origen !== "Bono personal")) {
    const k = c.origen === ORIGEN_EQUIPO ? (c.partner_origen ?? "Sin partner") : miNombre;
    const g = mapa.get(k) ?? { partner: k, cuentas: [], falsas: 0, pendientes: 0, cerca: [] };
    g.cuentas.push(c);
    if (esFalsa(c)) g.falsas++;
    else if (situacion(c) === "pendiente") g.pendientes++;
    const cerca = cercaDeCalificar(c, vivos.get(c.cuenta));
    if (cerca) g.cerca.push({ c, ...cerca });
    mapa.set(k, g);
  }
  const grupos = Array.from(mapa.values()).sort((a, b) => b.cuentas.length - a.cuentas.length);
  const conCerca = grupos.filter((g) => g.cerca.length).map((g) => ({ ...g, cerca: [...g.cerca].sort((a, b) => b.progreso / b.meta - a.progreso / a.meta) })).sort((a, b) => b.cerca.length - a.cerca.length);
  // Partners que llevan más de 20 días sin traer un cliente nuevo.
  const sinClientes = grupos
    .map((g) => ({ g, s: sinTraerClientes(g.cuentas) }))
    .filter((x): x is { g: Grupo; s: { dias: number; ultimo: string } } => x.s !== null)
    .sort((a, b) => b.s.dias - a.s.dias);

  if (grupos.length === 0) {
    return (
      <div className={CARD}>
        <EmptyState variant="people" title="Todavía no hay equipo para mostrar" subtitle="Aparece cuando hay un corte de Revolution con cuentas." />
      </div>
    );
  }

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      notify("Mensaje copiado. Pegalo en WhatsApp.");
    } catch {
      notify("No se pudo copiar.", "error");
    }
  }

  async function guardarTelefono(partner: string) {
    const valor = (borrador[partner] ?? telefonos[partner] ?? "").trim();
    const { error } = await supabase.from("partner_contactos").upsert({ owner_id: userId, partner, whatsapp: valor || null });
    if (error) {
      notify("No pudimos guardar. ¿Corriste la migración 077?", "error");
      return;
    }
    setTelefonos((t) => ({ ...t, [partner]: valor }));
    setBorrador((b) => {
      const resto = { ...b };
      delete resto[partner];
      return resto;
    });
    notify("Guardado");
  }

  const acciones = (partner: string, mensaje: string) => {
    const wa = linkWhatsApp(telefonos[partner], mensaje);
    return (
      <span className="flex flex-none items-center gap-3">
        <button type="button" onClick={() => copiar(mensaje)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent">
          <Copy size={13} strokeWidth={2.2} /> Copiar mensaje
        </button>
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent">
            <MessageCircle size={13} strokeWidth={2.2} /> Enviar
          </a>
        )}
      </span>
    );
  };

  const totCerca = conCerca.reduce((a, g) => a + g.cerca.length, 0);
  const totSin = sinClientes.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          [grupos.length, "partners"],
          [totCerca, "cerca de calificar"],
          [totSin, `sin traer clientes +${DIAS_SIN_CLIENTES} días`],
        ].map(([n, l]) => (
          <div key={l as string} className="rounded-xl border border-line bg-surface px-2 py-3 shadow-[var(--shadow)]">
            <div className="num text-[22px] font-bold">{n}</div>
            <div className="text-[11px] text-ink-faint">{l}</div>
          </div>
        ))}
      </div>

      <section>
        <h3 className="mb-2 text-[15px] font-semibold">Cerca de calificar</h3>
        {conCerca.length === 0 ? (
          <div className={`${CARD} text-[13px] text-ink-faint`}>Nadie está cerca por ahora.</div>
        ) : (
          <div className="flex flex-col gap-3">
            {conCerca.map((g) => (
              <div key={g.partner} className={CARD}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold">{g.partner}</span>
                  {acciones(g.partner, mensajeCerca(g.partner, g.cerca))}
                </div>
                <div className="flex flex-col gap-3">
                  {g.cerca.map(({ c, progreso, meta }) => (
                    <div key={c.cuenta}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
                        <span className="text-ink-soft">
                          Cuenta <span className="num font-semibold text-ink">{c.cuenta}</span> · {entero(c.neto_acumulado ?? 0)}
                        </span>
                        <span className="num text-ink-soft">
                          {money(progreso)} de US${meta} · faltan {money(meta - progreso)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                        <div className="h-1.5 rounded-full" style={{ width: `${Math.max(4, (progreso / meta) * 100)}%`, background: "var(--accent)" }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-[12px] text-ink-faint">
          Medido como en el panel de Exness (lo que gana el partner, 20% del spread): para calificar, de 100 a 599 → US$15, de 600 a 999 → US$25, desde 1.000 → US$35, según lo depositado neto.
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[15px] font-semibold">Partners sin traer clientes hace más de {DIAS_SIN_CLIENTES} días</h3>
        {sinClientes.length === 0 ? (
          <div className={`${CARD} text-[13px] text-ink-faint`}>Todos sumaron clientes en los últimos {DIAS_SIN_CLIENTES} días.</div>
        ) : (
          <div className="flex flex-col gap-3">
            {sinClientes.map(({ g, s }) => (
              <div key={g.partner} className={CARD}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold">{g.partner}</span>
                  {acciones(g.partner, mensajeSinClientes(g.partner, s.dias, s.ultimo))}
                </div>
                <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
                  <span className="text-ink-soft">
                    Último cliente: {fmtDate(s.ultimo)} · {g.cuentas.length} cuentas en total
                  </span>
                  <span className="num font-semibold text-warn">hace {s.dias} días</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <details className={`group ${CARD}`}>
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] font-semibold">
          <span className="flex-1">Todos los partners ({grupos.length})</span>
          <span className="text-[12px] text-accent group-open:hidden">Ver</span>
          <span className="hidden text-[12px] text-accent group-open:inline">Ocultar</span>
        </summary>
        <p className="mb-2 mt-2 text-[12px] text-ink-faint">Cargá el WhatsApp de cada partner y el mensaje se manda directo, sin copiar.</p>
        {grupos.map((g) => {
          const tel = borrador[g.partner] ?? telefonos[g.partner] ?? "";
          return (
            <form
              key={g.partner}
              onSubmit={(e) => {
                e.preventDefault();
                guardarTelefono(g.partner);
              }}
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-2.5 first:border-t-0"
            >
              <div className="min-w-[160px] flex-1">
                <div className="truncate text-[13px] font-semibold">{g.partner}</div>
                <div className="text-[12px] text-ink-faint">
                  {g.cuentas.length} cuentas · {g.pendientes} pendientes · {g.falsas} falsas
                </div>
              </div>
              <input
                value={tel}
                onChange={(e) => setBorrador({ ...borrador, [g.partner]: e.target.value })}
                placeholder="WhatsApp (+54 9 …)"
                inputMode="tel"
                aria-label={`WhatsApp de ${g.partner}`}
                className="input w-48"
              />
              {borrador[g.partner] !== undefined && borrador[g.partner] !== (telefonos[g.partner] ?? "") && (
                <button type="submit" className="btn-primary px-3 py-1.5 text-[12px]">
                  Guardar
                </button>
              )}
            </form>
          );
        })}
      </details>
    </div>
  );
}
