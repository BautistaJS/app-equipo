"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BADGE_ICONS, BADGE_LABELS } from "@/components/badges";
import { logInsigniaEvento } from "@/lib/celebrations";
import { fireConfetti } from "@/lib/confetti";
import { playCalificado } from "@/lib/sound";
import { vibrar } from "@/lib/haptics";
import { useToast } from "@/components/toast-provider";

const CADA_MS = 2 * 60 * 1000;
const DESDE = "2026-09";

const HITOS = [
  { id: "primer_cliente", check: (t: number) => t >= 1 },
  { id: "diez_clientes", check: (_t: number, c: number) => c >= 10 },
  { id: "veinticinco_clientes", check: (_t: number, c: number) => c >= 25 },
  { id: "primer_millon", check: (_t: number, _c: number, ars: number) => ars >= 1_000_000 },
] as const;

/**
 * Hitos personales por números redondos (1er cliente, 10, 25, primer millón facturado): los detecta
 * en cualquier pantalla (no solo en Perfil) y los festeja apenas se cruzan, una sola vez por persona
 * — el mismo profiles.badges_unlocked que usa la grilla de insignias del Perfil es la fuente de verdad,
 * así que no se duplica el festejo si luego visita esa pantalla.
 */
export default function HitosWatcher({ userId, nombre }: { userId: string; nombre: string }) {
  const pathname = usePathname();
  const ultimo = useRef(0);
  const notify = useToast();

  useEffect(() => {
    const ahora = new Date().getTime();
    if (ahora - ultimo.current < CADA_MS) return;
    ultimo.current = ahora;

    (async () => {
      const supabase = createClient();
      const [{ data: perfil }, { count: totalClientes }, { count: calificados }, { data: ingresos }] = await Promise.all([
        supabase.from("profiles").select("badges_unlocked").eq("id", userId).maybeSingle(),
        supabase.from("clientes").select("id", { count: "exact", head: true }).eq("owner_id", userId),
        supabase
          .from("clientes")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", userId)
          .eq("calificado", true)
          .gte("mes_calificacion", DESDE),
        supabase.from("ingresos").select("monto_ars").eq("owner_id", userId).gte("mes", DESDE),
      ]);
      if (!perfil) return;

      const vistas = new Set(perfil.badges_unlocked ?? []);
      const totalIngresoArs = (ingresos ?? []).reduce((s, i) => s + Number(i.monto_ars || 0), 0);
      const nuevas = HITOS.filter((h) => !vistas.has(h.id) && h.check(totalClientes ?? 0, calificados ?? 0, totalIngresoArs));
      if (nuevas.length === 0) return;

      await supabase
        .from("profiles")
        .update({ badges_unlocked: [...vistas, ...nuevas.map((h) => h.id)] })
        .eq("id", userId);

      vibrar("logro");
      playCalificado();
      fireConfetti(2400);
      for (const h of nuevas) {
        const icon = BADGE_ICONS[h.id];
        const label = BADGE_LABELS[h.id];
        notify(`${icon} ¡Llegaste a "${label}"!`);
        logInsigniaEvento(nombre, icon, label);
        fetch("/api/push/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope: "celebracion",
            titulo: `${icon} ¡Nueva insignia desbloqueada!`,
            cuerpo: `${nombre} consiguió "${label}" 🎉`,
          }),
        }).catch(() => {});
      }
    })();
  }, [pathname, userId, nombre, notify]);

  return null;
}
