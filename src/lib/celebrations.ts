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

export async function sendCelebration(clienteNombre: string, ownerNombre: string) {
  try {
    const { channel, readyPromise } = ensureSendChannel();
    await readyPromise;
    await channel.send({ type: "broadcast", event: "nuevo_cliente", payload: { clienteNombre, ownerNombre } });
  } catch {
    // Si falla el broadcast no pasa nada grave — el cliente ya se guardó igual.
  }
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
