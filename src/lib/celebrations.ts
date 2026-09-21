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

function logEvento(tipo: "cliente_nuevo" | "cliente_calificado" | "racha_record" | "insignia", titulo: string, cuerpo: string, actorNombre: string) {
  const supabase = createClient();
  supabase
    .rpc("log_evento_equipo", { p_tipo: tipo, p_titulo: titulo, p_cuerpo: cuerpo, p_actor_nombre: actorNombre })
    .then(() => {});
}

export async function sendCelebration(clienteNombre: string, ownerNombre: string) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_cliente", payload: { clienteNombre, ownerNombre } });
  } catch {
    // Si falla el broadcast no pasa nada grave — el cliente ya se guardó igual.
  }
}

/**
 * Cartel en vivo (para quien tiene la app abierta ahora) + notificación
 * persistente y push real (para todos, la vean o no en el momento).
 */
export async function celebrarClienteNuevo(clienteNombre: string, ownerNombre: string) {
  sendCelebration(clienteNombre, ownerNombre);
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
  sendCalificado(clienteNombre, ownerNombre);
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

async function sendCalificado(clienteNombre: string, ownerNombre: string) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_calificado", payload: { clienteNombre, ownerNombre } });
  } catch {
    // El cliente ya quedó calificado igual.
  }
}

export async function sendRecordCelebration(ownerNombre: string, dias: number) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_record", payload: { ownerNombre, dias } });
  } catch {
    // idem — no es grave si el cartel en vivo no sale.
  }
}

/**
 * Igual que celebrarClienteNuevo, pero para cuando alguien supera su propia
 * racha más larga (distinto del aviso de racha normal / insignia 7-30 días).
 */
export async function celebrarRecordPersonal(ownerNombre: string, dias: number) {
  sendRecordCelebration(ownerNombre, dias);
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

export function onCelebration(cb: (payload: { clienteNombre: string; ownerNombre: string }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_cliente" }, ({ payload }) => {
    cb(payload as { clienteNombre: string; ownerNombre: string });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export function onCalificadoCelebration(cb: (payload: { clienteNombre: string; ownerNombre: string }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_calificado" }, ({ payload }) => {
    cb(payload as { clienteNombre: string; ownerNombre: string });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export function onRecordCelebration(cb: (payload: { ownerNombre: string; dias: number }) => void) {
  const supabase = createClient();
  const ch = supabase.channel(TOPIC);
  ch.on("broadcast", { event: "nuevo_record" }, ({ payload }) => {
    cb(payload as { ownerNombre: string; dias: number });
  });
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
