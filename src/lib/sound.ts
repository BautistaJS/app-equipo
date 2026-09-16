const STORAGE_KEY = "notif-sound";

export function notifSoundEnabled() {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(STORAGE_KEY) !== "off";
}

export function setNotifSoundEnabled(enabled: boolean) {
  localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
}

function getAudioCtxClass() {
  return window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

// Mobile (iOS/Android) solo deja arrancar o reanudar un AudioContext dentro
// de un gesto directo del usuario (tap/click) — un sonido disparado por un
// evento de red (como una notificación en tiempo real) llega sin ese gesto,
// así que en mobile queda mudo salvo que reutilicemos un contexto que ya se
// desbloqueó antes en un toque real. Desktop no tiene esta restricción, pero
// reutilizar el mismo contexto ahí tampoco molesta.
let sharedCtx: AudioContext | null = null;
let primed = false;

export function primeNotifSound() {
  if (primed) return;
  const AudioCtxClass = getAudioCtxClass();
  if (!AudioCtxClass) return;
  try {
    if (!sharedCtx) sharedCtx = new AudioCtxClass();
    if (sharedCtx.state === "suspended") sharedCtx.resume();
    primed = true;
  } catch {
    // Si falla, playNotifSound cae a crear un contexto nuevo al vuelo.
  }
}

/** Campanita de dos notas, generada con Web Audio — no depende de ningún archivo de audio. */
export function playNotifSound() {
  if (!notifSoundEnabled()) return;
  try {
    const AudioCtxClass = getAudioCtxClass();
    if (!AudioCtxClass) return;
    const ctx = sharedCtx ?? new AudioCtxClass();
    if (ctx.state === "suspended") ctx.resume();
    const now = ctx.currentTime;

    function tone(freq: number, start: number, duration: number, peak: number) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(peak, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.05);
    }

    tone(880, 0, 0.14, 0.18);
    tone(1318.5, 0.1, 0.22, 0.14);

    if (ctx !== sharedCtx) setTimeout(() => ctx.close(), 600);
  } catch {
    // Silencioso si el navegador bloquea audio sin interacción previa del usuario.
  }
}
