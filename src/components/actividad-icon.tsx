import { Video, Clapperboard, Smartphone, MessageCircle, Send, Flame, BookOpen, Dumbbell, type LucideIcon } from "lucide-react";
import type { ActividadKey } from "@/lib/actividades";

const ICONOS: Record<ActividadKey, LucideIcon> = {
  contenido: Video,
  reel: Clapperboard,
  historias: Smartphone,
  testimonios: MessageCircle,
  presentaciones: Send,
  seguimiento: Flame,
  estudio: BookOpen,
  gimnasio: Dumbbell,
};

/** Ícono de marca por actividad (mismo trazo que el resto de la app), en vez del emoji del sistema. */
export default function ActividadIcon({ tipo, size = 16 }: { tipo: string; size?: number }) {
  const Icon = ICONOS[tipo as ActividadKey];
  if (!Icon) return null;
  return <Icon size={size} strokeWidth={2} className="flex-none" />;
}
