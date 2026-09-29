import { createClient } from "@/lib/supabase/client";
import type { RealtimeChannel } from "@supabase/supabase-js";

const TOPIC = "team-celebrations";

let sendChannel: RealtimeChannel | null = null;
let ready: Promise<void> | null = null;

function ensureSendChannel() {
  if (!sendChannel) {
    const supabase = createClient();
    sendChannel = supabase.channel(TOPIC);
    ready = new Promise((resolve) => {
      sendChannel!.subscribe((status) => {
        if (status === "SUBSCRIBED") resolve();
      });
    });
  }
  return { channel: sendChannel!, readyPromise: ready! };
}

function logEvento(tipo: "cliente_nuevo" | "cliente_calificado" | "racha_record" | "insignia" | "nivel_subida", titulo: string, cuerpo: string, actorNombre: string) {
  const supabase = createClient();
  supabase
    .rpc("log_evento_equipo", { p_tipo: tipo, p_titulo: titulo, p_cuerpo: cuerpo, p_actor_nombre: actorNombre })
    .then(() => {});
}

/** Id de quien está logueado (leído de la sesión local, sin ir a la red). */
async function miId() {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  return session?.user.id ?? null;
}

/** Aplauso (👏 / 🔥) a un compañero por un festejo: le llega notificación y push. */
export async function aplaudirA(destino: string, emoji: "👏" | "🔥", contexto: string) {
  try {
    await fetch("/api/push/aplauso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destino, emoji, contexto }),
    });
  } catch {
    // Si falla, el aplauso simplemente no llega.
  }
}

export async function sendCelebration(clienteNombre: string, ownerNombre: string, ownerId: string | null) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_cliente", payload: { clienteNombre, ownerNombre, ownerId } });
  } catch {
    // Si falla el broadcast no pasa nada grave — el cliente ya se guardó igual.
  }
}

/**
 * Cartel en vivo (para quien tiene la app abierta ahora) + notificación
 * persistente y push real (para todos, la vean o no en el momento).
 */
export async function celebrarClienteNuevo(clienteNombre: string, ownerNombre: string) {
  const ownerId = await miId();
  sendCelebration(clienteNombre, ownerNombre, ownerId);
  logEvento("cliente_nuevo", "🥳 Nuevo cliente firmado", `${ownerNombre} sumó a ${clienteNombre}`, ownerNombre);
  try {
    await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "celebracion",
        titulo: "🥳 ¡Nuevo cliente firmado!",
        cuerpo: `${ownerNombre} acaba de firmar un nuevo cliente!! Felicidades 🥳`,
      }),
    });
  } catch {
    // El cartel en vivo ya se mandó — si falla el push no hay drama.
  }
}

export async function celebrarClienteCalificado(clienteNombre: string, ownerNombre: string) {
  const ownerId = await miId();
  sendCalificado(clienteNombre, ownerNombre, ownerId);
  logEvento("cliente_calificado", "🏅 Nuevo calificado", `${ownerNombre} calificó a ${clienteNombre}`, ownerNombre);
  try {
    await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "celebracion",
        titulo: "🏅 ¡NUEVO CALIFICADO!",
        cuerpo: `${ownerNombre} acaba de calificar a ${clienteNombre}!! A festejar 🎉🏅`,
      }),
    });
  } catch {
    // idem.
  }
}

async function sendCalificado(clienteNombre: string, ownerNombre: string, ownerId: string | null) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_calificado", payload: { clienteNombre, ownerNombre, ownerId } });
  } catch {
    // El cliente ya quedó calificado igual.
  }
}

export async function sendRecordCelebration(ownerNombre: string, dias: number, ownerId: string | null) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_record", payload: { ownerNombre, dias, ownerId } });
  } catch {
    // idem — no es grave si el cartel en vivo no sale.
  }
}

/**
 * Igual que celebrarClienteNuevo, pero para cuando alguien supera su propia
 * racha más larga (distinto del aviso de racha normal / insignia 7-30 días).
 */
export async function celebrarRecordPersonal(ownerNombre: string, dias: number) {
  const ownerId = await miId();
  sendRecordCelebration(ownerNombre, dias, ownerId);
  logEvento("racha_record", "🏆 Nuevo récord personal", `${ownerNombre} superó su racha más larga: ${dias} días`, ownerNombre);
  try {
    await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "celebracion",
        titulo: "🏆 ¡Nuevo récord personal!",
        cuerpo: `${ownerNombre} superó su propia racha más larga — ¡${dias} días seguidos! 🔥`,
      }),
    });
  } catch {
    // idem.
  }
}

export function logInsigniaEvento(ownerNombre: string, badgeIcon: string, badgeLabel: string) {
  logEvento("insignia", `${badgeIcon} Nueva insignia`, `${ownerNombre} consiguió "${badgeLabel}"`, ownerNombre);
}

export function onCelebration(cb: (payload: { clienteNombre: string; ownerNombre: string; ownerId: string | null }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_cliente" }, ({ payload }) => {
    cb(payload as { clienteNombre: string; ownerNombre: string; ownerId: string | null });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export function onCalificadoCelebration(cb: (payload: { clienteNombre: string; ownerNombre: string; ownerId: string | null }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_calificado" }, ({ payload }) => {
    cb(payload as { clienteNombre: string; ownerNombre: string; ownerId: string | null });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export function onRecordCelebration(cb: (payload: { ownerNombre: string; dias: number; ownerId: string | null }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_record" }, ({ payload }) => {
    cb(payload as { ownerNombre: string; dias: number; ownerId: string | null });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export async function celebrarSubidaNivel(ownerNombre: string, nivelNombre: string, nivelIcon: string) {
  const ownerId = await miId();
  try {
    const { channel, readyPromise } = ensureSendChannel();
    readyPromise.then(() =>
      channel.send({ type: "broadcast", event: "nuevo_nivel", payload: { ownerNombre, nivelNombre, nivelIcon, ownerId } }),
    );
  } catch {
    // idem.
  }
  logEvento("nivel_subida", `${nivelIcon} Subida de nivel`, `${ownerNombre} llegó a ${nivelNombre}`, ownerNombre);
  try {
    await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "celebracion",
        titulo: `${nivelIcon} ¡Subida de nivel!`,
        cuerpo: `${ownerNombre} llegó a ${nivelNombre}. ¡Aplaudilo! 👏`,
      }),
    });
  } catch {
    // idem.
  }
}

/** Push al sumar puntos a una meta puntual — felicita mencionando la meta y lo aportado. */
export async function celebrarAporteMeta(
  personaNombre: string,
  cantidad: number,
  metaTitulo: string,
  metaEmoji: string,
  completada: boolean,
) {
  try {
    await fetch("/api/push/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: "celebracion",
        titulo: completada ? `${metaEmoji} ¡Meta cumplida!` : `${metaEmoji} ¡Felicidades ${personaNombre}!`,
        cuerpo: completada
          ? `${personaNombre} llegó a la meta "${metaTitulo}" — ¡a festejar! 🎉`
          : `${personaNombre} sumó ${cantidad} a "${metaTitulo}"!! Se viene lo mejor 🚀`,
        url: "/dashboard",
      }),
    });
  } catch {
    // Si falla el push, el aporte ya quedó guardado igual.
  }
}

/** Cartel en vivo para quien recibe puntos de regalo de un admin — privado (no se
 * loguea en el feed público del equipo, a diferencia de cliente nuevo/calificado). */
export async function celebrarPuntosRegalo(destinoId: string, puntos: number, mensaje: string) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "puntos_regalo", payload: { puntos, mensaje, ownerId: destinoId } });
  } catch {
    // Si falla el cartel en vivo, el push privado que ya se mandó alcanza igual.
  }
}

export function onPuntosRegaloCelebration(cb: (payload: { puntos: number; mensaje: string; ownerId: string | null }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "puntos_regalo" }, ({ payload }) => {
    cb(payload as { puntos: number; mensaje: string; ownerId: string | null });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export function onNivelCelebration(
  cb: (payload: { ownerNombre: string; nivelNombre: string; nivelIcon: string; ownerId: string | null }) => void,
) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_nivel" }, ({ payload }) => {
    cb(payload as { ownerNombre: string; nivelNombre: string; nivelIcon: string; ownerId: string | null });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
