"use client";

import { avisoTope } from "@/lib/topes";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { UserSettings } from "@/lib/database.types";
import { CATEGORIAS_GASTO, commissionForFondeo, currentMonthKey, todayLocalISO } from "@/lib/utils";
import { registrarIngresoCpa, registrarIngresoSpread } from "@/lib/registrar-ingreso";
import { celebrarClienteNuevo } from "@/lib/celebrations";
import { fireBills } from "@/lib/billetes";
import { vibrar } from "@/lib/haptics";
import { useToast } from "@/components/toast-provider";
import Modal from "@/components/modal";
import { Plus, Users, Wallet, TrendingUp } from "lucide-react";

type Tab = "cliente" | "gasto" | "ingreso" | null;

/** Botón flotante para cargar algo rápido (cliente, gasto o ingreso) sin ir a la sección. */
export default function QuickAddFab() {
  const supabase = createClient();
  const notify = useToast();
  const [userId, setUserId] = useState<string | null>(null);
  const [meNombre, setMeNombre] = useState<string | null>(null);
  const [settings, setSettings] = useState<UserSettings>({ owner_id: "", usd_rate: 1570, ahorro_pct_default: 20 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [tab, setTab] = useState<Tab>(null);
  const [saving, setSaving] = useState(false);

  const [cliente, setCliente] = useState({ nombre: "", fecha: todayLocalISO(), fondeo: "" });
  const [gasto, setGasto] = useState({ categoria: CATEGORIAS_GASTO[0], monto: "", descripcion: "" });
  const [ingreso, setIngreso] = useState({ tipo: "spread" as "spread" | "cpa", monto: "", moneda: "ARS" as "ARS" | "USD" });

  useEffect(() => {
    if (menuOpen) {
      setMenuVisible(true);
      return;
    }
    const t = window.setTimeout(() => setMenuVisible(false), 160);
    return () => window.clearTimeout(t);
  }, [menuOpen]);

  // La paleta de comandos (⌘K) dispara esto para abrir directo en una pestaña.
  useEffect(() => {
    function onQuickAddOpen(e: Event) {
      const detail = (e as CustomEvent<Tab>).detail;
      if (detail) setTab(detail);
    }
    window.addEventListener("quick-add-open", onQuickAddOpen);
    return () => window.removeEventListener("quick-add-open", onQuickAddOpen);
  }, []);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      const [{ data: profile }, { data: us }] = await Promise.all([
        supabase.from("profiles").select("nombre").eq("id", user.id).maybeSingle(),
        supabase.from("user_settings").select("*").eq("owner_id", user.id).maybeSingle(),
      ]);
      setMeNombre(profile?.nombre ?? null);
      if (us) setSettings(us);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function closeAll() {
    setMenuOpen(false);
    setTab(null);
  }

  async function submitCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !cliente.nombre.trim()) return;
    setSaving(true);
    const payload = {
      owner_id: userId,
      nombre: cliente.nombre.trim(),
      fecha: cliente.fecha || null,
      fondeo: cliente.fondeo.trim() || null,
      comision: cliente.fondeo.trim() ? commissionForFondeo(cliente.fondeo) : null,
      calificado: false,
    };
    const { error } = await supabase.from("clientes").insert(payload);
    setSaving(false);
    if (error) {
      notify("No pudimos guardar — probá desde Clientes", "error");
      return;
    }
    notify(`${payload.nombre} se agregó a la cartera`);
    vibrar("exito");
    fireBills();
    if (payload.fecha === todayLocalISO()) {
      celebrarClienteNuevo(payload.nombre, meNombre ?? "Alguien del equipo");
    }
    setCliente({ nombre: "", fecha: todayLocalISO(), fondeo: "" });
    closeAll();
  }

  async function submitGasto(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !gasto.monto) return;
    setSaving(true);
    const { error } = await supabase.from("finanzas").insert({
      owner_id: userId,
      tipo: "gasto",
      fecha: todayLocalISO(),
      categoria: gasto.categoria,
      descripcion: gasto.descripcion.trim() || gasto.categoria,
      monto: Number(gasto.monto),
    });
    setSaving(false);
    if (error) {
      notify("No pudimos guardar — probá desde Finanzas", "error");
      return;
    }
    notify("Gasto registrado");
    const {
      data: { user: yo },
    } = await supabase.auth.getUser();
    if (yo) {
      const aviso = await avisoTope(supabase, yo.id, gasto.categoria, null);
      if (aviso) notify(aviso, "info");
    }
    setGasto({ categoria: CATEGORIAS_GASTO[0], monto: "", descripcion: "" });
    closeAll();
  }

  async function submitIngreso(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !ingreso.monto) return;
    setSaving(true);
    if (ingreso.tipo === "spread") {
      await registrarIngresoSpread(supabase, {
        ownerId: userId,
        fecha: todayLocalISO(),
        monto: Number(ingreso.monto),
        moneda: ingreso.moneda,
        usdRate: settings.usd_rate,
        ahorroPct: settings.ahorro_pct_default,
      });
    } else {
      await registrarIngresoCpa(supabase, {
        ownerId: userId,
        mes: currentMonthKey(),
        monto: Number(ingreso.monto),
        moneda: ingreso.moneda,
        usdRate: settings.usd_rate,
      });
    }
    setSaving(false);
    notify("Ingreso registrado");
    setIngreso({ tipo: "spread", monto: "", moneda: "ARS" });
    closeAll();
  }

  if (!userId) return null;

  return (
    <>
      <div className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] right-4 z-[58] flex flex-col items-end gap-2 md:bottom-6 md:right-6">
        {menuVisible && (
          <div className="flex flex-col items-end gap-2" data-closing={!menuOpen || undefined}>
            <button
              onClick={() => {
                setTab("ingreso");
                setMenuOpen(false);
              }}
              className="fab-menu-item flex items-center gap-2 rounded-full border border-line bg-surface py-2 pl-3.5 pr-2.5 text-[13px] font-semibold shadow-[var(--shadow-lift)]"
              style={{ animationDelay: "80ms" }}
            >
              Ingreso
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent">
                <TrendingUp size={15} strokeWidth={2} />
              </span>
            </button>
            <button
              onClick={() => {
                setTab("gasto");
                setMenuOpen(false);
              }}
              className="fab-menu-item flex items-center gap-2 rounded-full border border-line bg-surface py-2 pl-3.5 pr-2.5 text-[13px] font-semibold shadow-[var(--shadow-lift)]"
              style={{ animationDelay: "40ms" }}
            >
              Gasto
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Wallet size={15} strokeWidth={2} />
              </span>
            </button>
            <button
              onClick={() => {
                setTab("cliente");
                setMenuOpen(false);
              }}
              className="fab-menu-item flex items-center gap-2 rounded-full border border-line bg-surface py-2 pl-3.5 pr-2.5 text-[13px] font-semibold shadow-[var(--shadow-lift)]"
              style={{ animationDelay: "0ms" }}
            >
              Cliente
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Users size={15} strokeWidth={2} />
              </span>
            </button>
          </div>
        )}
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex h-14 w-14 items-center justify-center rounded-full text-white transition-[transform,box-shadow] duration-200 ease-out active:scale-95"
          style={{
            background: "var(--brand-gradient)",
            transform: menuOpen ? "translateY(-3px)" : "none",
            boxShadow: menuOpen
              ? "0 16px 32px -8px rgba(0,0,0,0.42), 0 6px 14px -4px rgba(0,0,0,0.3)"
              : "var(--shadow-lift)",
          }}
          title="Cargar algo rápido"
        >
          {/* Un "+" girado 45° ya dibuja una X — así el ícono gira en vez de saltar de uno a otro. */}
          <Plus
            size={24}
            strokeWidth={2.5}
            className="transition-transform duration-200 ease-out"
            style={{ transform: menuOpen ? "rotate(45deg)" : "rotate(0deg)" }}
          />
        </button>
      </div>

      <Modal open={tab === "cliente"} title="Cliente rápido" onClose={() => !saving && setTab(null)}>
        <form onSubmit={submitCliente} className="flex flex-col gap-2.5">
          <input
            value={cliente.nombre}
            onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })}
            placeholder="Nombre"
            required
            autoFocus
            className="input"
          />
          <input
            type="date"
            value={cliente.fecha}
            onChange={(e) => setCliente({ ...cliente, fecha: e.target.value })}
            className="input"
          />
          <input
            value={cliente.fondeo}
            onChange={(e) => setCliente({ ...cliente, fondeo: e.target.value })}
            placeholder="Fondeo (opcional) — ej: $600"
            className="input"
          />
          <p className="text-[12px] text-ink-faint">Lo demás (teléfono, cuenta, calificación…) lo completás después en Clientes.</p>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Guardando…" : "Guardar cliente"}
          </button>
        </form>
      </Modal>

      <Modal open={tab === "gasto"} title="Gasto rápido" onClose={() => !saving && setTab(null)}>
        <form onSubmit={submitGasto} className="flex flex-col gap-2.5">
          <select
            value={gasto.categoria}
            onChange={(e) => setGasto({ ...gasto, categoria: e.target.value })}
            className="input"
          >
            {CATEGORIAS_GASTO.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            value={gasto.monto}
            onChange={(e) => setGasto({ ...gasto, monto: e.target.value })}
            placeholder="Monto"
            required
            autoFocus
            className="input"
          />
          <input
            value={gasto.descripcion}
            onChange={(e) => setGasto({ ...gasto, descripcion: e.target.value })}
            placeholder="Descripción (opcional)"
            className="input"
          />
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Guardando…" : "Guardar gasto"}
          </button>
        </form>
      </Modal>

      <Modal open={tab === "ingreso"} title="Ingreso rápido" onClose={() => !saving && setTab(null)}>
        <form onSubmit={submitIngreso} className="flex flex-col gap-2.5">
          <div className="flex gap-2">
            <select
              value={ingreso.tipo}
              onChange={(e) => setIngreso({ ...ingreso, tipo: e.target.value as "spread" | "cpa" })}
              className="input"
            >
              <option value="spread">Spread</option>
              <option value="cpa">CPA</option>
            </select>
            <select
              value={ingreso.moneda}
              onChange={(e) => setIngreso({ ...ingreso, moneda: e.target.value as "ARS" | "USD" })}
              className="input"
            >
              <option value="ARS">ARS</option>
              <option value="USD">USD</option>
            </select>
          </div>
          <input
            type="number"
            step="0.01"
            value={ingreso.monto}
            onChange={(e) => setIngreso({ ...ingreso, monto: e.target.value })}
            placeholder="Monto"
            required
            autoFocus
            className="input"
          />
          {ingreso.tipo === "spread" && (
            <p className="text-[12px] text-ink-faint">
              Se separa automático {settings.ahorro_pct_default}% a ahorro, como en Finanzas.
            </p>
          )}
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Guardando…" : "Guardar ingreso"}
          </button>
        </form>
      </Modal>
    </>
  );
}
