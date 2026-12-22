import type { Notificacion } from "@/lib/database.types";

/** A dónde lleva tocar cada notificación (y cómo se llama el destino). Las de un cliente puntual lo abren ya filtrado. */
export function destinoNotificacion(n: Pick<Notificacion, "tipo" | "cliente_id"> & { titulo?: string }): { href: string; etiqueta: string } {
  switch (n.tipo) {
    case "cliente_viejo":
    case "seguimiento_cliente":
    case "cliente_enfriado":
      return n.cliente_id
        ? { href: `/dashboard/clientes/${n.cliente_id}`, etiqueta: "Ver el cliente" }
        : { href: "/dashboard/clientes", etiqueta: "Ver clientes" };
    case "exness":
      return n.cliente_id
        ? { href: `/dashboard/clientes/${n.cliente_id}`, etiqueta: "Ver el cliente" }
        : { href: /cerca de calificar|sin traer clientes|sin fondear/i.test(n.titulo ?? "") ? "/dashboard/exness?tab=equipo" : "/dashboard/exness", etiqueta: "Ver sincronización" };
    case "celebracion":
    case "aplauso":
      return { href: "/dashboard/equipo", etiqueta: "Ver en Equipo" };
    case "pulso_diario":
      return { href: "/dashboard", etiqueta: "Responder" };
    case "ranking_podio":
      return { href: "/dashboard", etiqueta: "Ver el ranking" };
    default:
      return { href: "/dashboard", etiqueta: "Ir al Resumen" };
  }
}

export type PestanaNotif = "todas" | "equipo" | "clientes";

const EQUIPO: Notificacion["tipo"][] = ["celebracion", "aplauso", "admin", "inactividad", "ranking_podio"];
const CLIENTES: Notificacion["tipo"][] = ["cliente_viejo", "seguimiento_cliente", "cliente_enfriado", "exness", "resumen_diario"];

export function enPestana(tipo: Notificacion["tipo"], pestana: PestanaNotif) {
  if (pestana === "todas") return true;
  return (pestana === "equipo" ? EQUIPO : CLIENTES).includes(tipo);
}

export type NotifItem = {
  key: string;
  ids: string[];
  tipo: Notificacion["tipo"];
  titulo: string;
  cuerpo: string;
  cliente_id: string | null;
  from_nombre: string | null;
  created_at: string;
  leido: boolean;
  cantidad: number;
};

function nombreDe(cuerpo: string) {
  return cuerpo.match(/^(.+?) (?:acaba de|te aplaudió|superó|subió|llegó)/)?.[1] ?? null;
}

function listaNombres(nombres: string[]) {
  const unicos = [...new Set(nombres)];
  if (unicos.length <= 2) return unicos.join(" y ");
  return `${unicos.slice(0, 2).join(", ")} y ${unicos.length - 2} más`;
}

/** Junta los festejos y aplausos repetidos del mismo día en una sola fila ("Matías, Selena y 2 más firmaron clientes"). */
export function agruparNotificaciones(notifs: Notificacion[]): NotifItem[] {
  const salida: NotifItem[] = [];
  const grupos = new Map<string, Notificacion[]>();
  const orden: (Notificacion | string)[] = [];

  for (const n of notifs) {
    if (n.tipo === "celebracion" || n.tipo === "aplauso") {
      const clave = `${n.tipo}|${n.titulo.replace(/^\S+ .+? te aplaudió$/, "aplauso")}|${n.created_at.slice(0, 10)}`;
      const g = grupos.get(clave);
      if (g) g.push(n);
      else {
        grupos.set(clave, [n]);
        orden.push(clave);
      }
    } else {
      orden.push(n);
    }
  }

  for (const o of orden) {
    if (typeof o !== "string") {
      salida.push({ key: o.id, ids: [o.id], tipo: o.tipo, titulo: o.titulo, cuerpo: o.cuerpo, cliente_id: o.cliente_id, from_nombre: o.from_nombre, created_at: o.created_at, leido: o.leido, cantidad: 1 });
      continue;
    }
    const g = grupos.get(o)!;
    const base = g[0];
    if (g.length === 1) {
      salida.push({ key: base.id, ids: [base.id], tipo: base.tipo, titulo: base.titulo, cuerpo: base.cuerpo, cliente_id: null, from_nombre: base.from_nombre, created_at: base.created_at, leido: base.leido, cantidad: 1 });
      continue;
    }
    const nombres = g.map((n) => (n.tipo === "aplauso" ? n.from_nombre : nombreDe(n.cuerpo))).filter(Boolean) as string[];
    const lista = listaNombres(nombres);
    let titulo = `${base.titulo} (${g.length})`;
    let cuerpo = lista ? `${lista} · ${g.length} en total` : `${g.length} avisos`;
    if (base.tipo === "aplauso") {
      titulo = `👏 ${g.length} aplausos`;
      cuerpo = `${lista} te aplaudieron`;
    } else if (base.titulo.includes("Nuevo cliente firmado")) {
      titulo = `🥳 ${g.length} clientes firmados`;
      cuerpo = `${lista} firmaron clientes`;
    } else if (base.titulo.includes("NUEVO CALIFICADO")) {
      titulo = `🏅 ${g.length} nuevos calificados`;
      cuerpo = `${lista} calificaron clientes`;
    }
    salida.push({
      key: o,
      ids: g.map((n) => n.id),
      tipo: base.tipo,
      titulo,
      cuerpo,
      cliente_id: null,
      from_nombre: null,
      created_at: base.created_at,
      leido: g.every((n) => n.leido),
      cantidad: g.length,
    });
  }
  return salida;
}
