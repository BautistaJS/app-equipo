import { Target, Smartphone, Phone, Flame, Video, Ticket, type LucideIcon } from "lucide-react";
import type { ActividadKey } from "@/lib/actividades";

const ICONOS: Record<ActividadKey, LucideIcon> = {
  presentacion: Target,
  contacto_frio: Smartphone,
  llamada_1a1: Phone,
  seguimiento: Flame,
  sesion_en_vivo: Video,
  entrada_evento: Ticket,
};

/** Ícono de marca por actividad (mismo trazo que el resto de la app), en vez del emoji del sistema. */
export default function ActividadIcon({ tipo, size = 16 }: { tipo: string; size?: number }) {
  const Icon = ICONOS[tipo as ActividadKey];
  if (!Icon) return null;
  return <Icon size={size} strokeWidth={2} className="flex-none" />;
}
