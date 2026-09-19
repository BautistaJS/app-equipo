export type ActividadKey =
  | "presentacion"
  | "contacto_frio"
  | "llamada_1a1"
  | "seguimiento"
  | "sesion_en_vivo"
  | "entrada_evento";

export const ACTIVIDADES: { key: ActividadKey; label: string; corto: string; emoji: string }[] = [
  { key: "presentacion", label: "Mandar presentaciones", corto: "Presentaciones", emoji: "🎯" },
  { key: "contacto_frio", label: "Contactar en frío", corto: "Contactos en frío", emoji: "📲" },
  { key: "llamada_1a1", label: "Llamada 1 a 1", corto: "Llamadas 1 a 1", emoji: "📞" },
  { key: "seguimiento", label: "Seguimiento a un cliente", corto: "Seguimientos", emoji: "🔥" },
  { key: "sesion_en_vivo", label: "Invitar a sesión en vivo", corto: "Invitaciones a sesión", emoji: "🎥" },
  { key: "entrada_evento", label: "Vender entradas al evento", corto: "Entradas vendidas", emoji: "🎟️" },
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
