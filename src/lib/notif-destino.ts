import type { Notificacion } from "@/lib/database.types";

/** A dónde lleva tocar cada tipo de notificación (y cómo se llama el destino). */
export function destinoNotificacion(tipo: Notificacion["tipo"]): { href: string; etiqueta: string } {
  switch (tipo) {
    case "cliente_viejo":
    case "seguimiento_cliente":
      return { href: "/dashboard/clientes", etiqueta: "Ver clientes" };
    case "celebracion":
    case "aplauso":
      return { href: "/dashboard/equipo", etiqueta: "Ver en Equipo" };
    case "racha_riesgo":
    case "inactividad":
    case "resumen_diario":
    case "admin":
    default:
      return { href: "/dashboard", etiqueta: "Ir al Resumen" };
  }
}
