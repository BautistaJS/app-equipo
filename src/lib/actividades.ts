export type ActividadKey =
  | "contenido"
  | "reel"
  | "historias"
  | "testimonios"
  | "presentaciones"
  | "seguimiento"
  | "estudio"
  | "gimnasio";

/** Tareas reales que hace la mayoría del equipo (reemplazan la lista vieja de
 * embudo de presentaciones/contacto frío, que ya no reflejaba lo que se hace). */
export const ACTIVIDADES: { key: ActividadKey; label: string; corto: string; emoji: string }[] = [
  { key: "contenido", label: "Grabar contenido", corto: "Contenido grabado", emoji: "🎥" },
  { key: "reel", label: "Subir un reel", corto: "Reels subidos", emoji: "🎬" },
  { key: "historias", label: "Subir historias/estados", corto: "Historias subidas", emoji: "📱" },
  { key: "testimonios", label: "Testimonios en grupos de WhatsApp", corto: "Testimonios", emoji: "💬" },
  { key: "presentaciones", label: "Enviar presentaciones de negocio", corto: "Presentaciones enviadas", emoji: "📤" },
  { key: "seguimiento", label: "Seguimiento a un cliente", corto: "Seguimientos", emoji: "🔥" },
  { key: "estudio", label: "Estudiar al menos 30 minutos", corto: "Sesiones de estudio", emoji: "📚" },
  { key: "gimnasio", label: "Ir al gimnasio", corto: "Días de gimnasio", emoji: "🏋️" },
];

export function actividadInfo(key: string) {
  return ACTIVIDADES.find((a) => a.key === key) ?? { key, label: key, corto: key, emoji: "✅" };
}

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Lunes de la semana de `d` (horario local), como YYYY-MM-DD. */
export function lunesDeLaSemana(d: Date = new Date()) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return iso(x);
}

export function sumarDias(fechaISO: string, dias: number) {
  const d = new Date(fechaISO + "T00:00:00");
  d.setDate(d.getDate() + dias);
  return iso(d);
}
