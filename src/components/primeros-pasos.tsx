"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getExistingPushSubscription, pushSupported } from "@/lib/push";
import ProgressBar from "@/components/progress-bar";

const DIAS_VISIBLE = 14;
const FIN = "primeros_pasos";
const K_NIVEL = "pp_nivel";
const K_CLIENTE = "pp_cliente";
const K_NOTIFS = "pp_notifs";

/**
 * Guía de 3 pasos para quien recién se suma. Cada paso completado y el cierre quedan guardados en el
 * perfil (tours_seen), así que al completarla desaparece para siempre, en cualquier dispositivo.
 */
export default function PrimerosPasos({ userId, tieneClientes }: { userId: string; tieneClientes: boolean }) {
  const supabase = createClient();
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const [hechos, setHechos] = useState({ cliente: false, notifs: false, nivel: false });

  function cerrarConAnimacion() {
    setClosing(true);
    setTimeout(() => setVisible(false), 320);
  }

  async function guardar(claves: string[]) {
    const { data } = await supabase.from("profiles").select("tours_seen").eq("id", userId).maybeSingle();
    const vistos = data?.tours_seen ?? [];
    const nuevas = claves.filter((c) => !vistos.includes(c));
    if (nuevas.length === 0) return;
    await supabase
      .from("profiles")
      .update({ tours_seen: [...vistos, ...nuevas] })
      .eq("id", userId);
  }

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("profiles").select("created_at,tours_seen").eq("id", userId).maybeSingle();
      const vistos = data?.tours_seen ?? [];
      if (vistos.includes(FIN)) return;
      if (data?.created_at) {
        const dias = (new Date().getTime() - new Date(data.created_at).getTime()) / 86400000;
        if (dias > DIAS_VISIBLE) return;
      }

      let notifs = vistos.includes(K_NOTIFS);
      if (!notifs) {
        if (pushSupported() && (await getExistingPushSubscription())) notifs = true;
        else {
          const { count } = await supabase
            .from("push_subscriptions")
            .select("id", { count: "exact", head: true })
            .eq("owner_id", userId);
          notifs = (count ?? 0) > 0;
        }
      }
      let nivel = vistos.includes(K_NIVEL);
      if (!nivel) {
        try {
          nivel = localStorage.getItem(`onb_nivel_${userId}`) === "1";
        } catch {}
      }
      const cliente = vistos.includes(K_CLIENTE) || tieneClientes;

      const nuevos = [cliente && K_CLIENTE, notifs && K_NOTIFS, nivel && K_NIVEL].filter(Boolean) as string[];
      if (cliente && notifs && nivel) {
        await guardar([...nuevos, FIN]);
        return;
      }
      await guardar(nuevos);
      setHechos({ cliente, notifs, nivel });
      setVisible(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function marcarNivel() {
    const siguen = { ...hechos, nivel: true };
    setHechos(siguen);
    if (siguen.cliente && siguen.notifs) {
      cerrarConAnimacion();
      await guardar([K_NIVEL, FIN]);
    } else {
      await guardar([K_NIVEL]);
    }
  }

  function ocultar() {
    cerrarConAnimacion();
    guardar([FIN]);
  }

  if (!visible) return null;

  const pasos = [
    { ok: hechos.cliente, texto: "Cargá tu primer cliente", href: "/dashboard/clientes", onClick: undefined },
    { ok: hechos.notifs, texto: "Activá las notificaciones", href: "/dashboard/perfil", onClick: undefined },
    { ok: hechos.nivel, texto: "Mirá tu nivel en el Perfil", href: "/dashboard/perfil", onClick: marcarNivel },
  ];
  const cantidad = pasos.filter((p) => p.ok).length;

  return (
    <div className={`mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)] ${closing ? "pp-fold" : ""}`}>
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold">Tus primeros pasos</h3>
          <div className="text-[12px] text-ink-soft">
            {cantidad} de {pasos.length} completados
          </div>
        </div>
        <button type="button" onClick={ocultar} className="text-[12px] font-semibold text-ink-faint hover:text-ink">
          Ocultar
        </button>
      </div>
      <ProgressBar pct={Math.round((cantidad / pasos.length) * 100)} />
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
