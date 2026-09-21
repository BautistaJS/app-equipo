"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getExistingPushSubscription, pushSupported } from "@/lib/push";
import ProgressBar from "@/components/progress-bar";

const DIAS_VISIBLE = 14;

/** Guía de 3 pasos para quien recién se suma: se ve durante las primeras 2 semanas o hasta cerrarla. */
export default function PrimerosPasos({ userId, tieneClientes }: { userId: string; tieneClientes: boolean }) {
  const supabase = createClient();
  const claveNivel = `onb_nivel_${userId}`;
  const claveCerrado = `onb_cerrado_${userId}`;
  const [reciente, setReciente] = useState(false);
  const [cerrado, setCerrado] = useState(true);
  const [notifs, setNotifs] = useState(false);
  const [nivelVisto, setNivelVisto] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("profiles").select("created_at").eq("id", userId).maybeSingle();
      if (data?.created_at) {
        const dias = (new Date().getTime() - new Date(data.created_at).getTime()) / 86400000;
        setReciente(dias <= DIAS_VISIBLE);
      }
      try {
        setCerrado(localStorage.getItem(claveCerrado) === "1");
        setNivelVisto(localStorage.getItem(claveNivel) === "1");
      } catch {
        setCerrado(false);
      }
      if (pushSupported()) setNotifs(!!(await getExistingPushSubscription()));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  function marcarNivel() {
    setNivelVisto(true);
    try {
      localStorage.setItem(claveNivel, "1");
    } catch {}
  }

  function cerrar() {
    setCerrado(true);
    try {
      localStorage.setItem(claveCerrado, "1");
    } catch {}
  }

  if (!reciente || cerrado) return null;

  const pasos = [
    { ok: tieneClientes, texto: "Cargá tu primer cliente", href: "/dashboard/clientes", onClick: undefined },
    { ok: notifs, texto: "Activá las notificaciones", href: "/dashboard/perfil", onClick: undefined },
    { ok: nivelVisto, texto: "Mirá tu nivel en el Perfil", href: "/dashboard/perfil", onClick: marcarNivel },
  ];
  const hechos = pasos.filter((p) => p.ok).length;

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold">
            {hechos === pasos.length ? "¡Listo, ya estás adentro! 🚀" : "Tus primeros pasos"}
          </h3>
          <div className="text-[12px] text-ink-soft">
            {hechos} de {pasos.length} completados
          </div>
        </div>
        <button type="button" onClick={cerrar} className="text-[12px] font-semibold text-ink-faint hover:text-ink">
          {hechos === pasos.length ? "Cerrar" : "Ocultar"}
        </button>
      </div>
      <ProgressBar pct={Math.round((hechos / pasos.length) * 100)} />
      <div className="mt-3 flex flex-col gap-1.5">
        {pasos.map((p) => (
          <Link
            key={p.texto}
            href={p.href}
            onClick={p.onClick}
            className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 text-[13px] transition-colors hover:bg-surface-2"
          >
            <span
              className={`flex h-5 w-5 flex-none items-center justify-center rounded-full border ${
                p.ok ? "border-accent bg-accent text-accent-ink" : "border-line"
              }`}
            >
              {p.ok && <Check size={12} strokeWidth={3} />}
            </span>
            <span className={p.ok ? "text-ink-faint line-through" : "font-medium"}>{p.texto}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
