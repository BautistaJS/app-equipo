const STORAGE_KEY = "notif-sound";

export function notifSoundEnabled() {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(STORAGE_KEY) !== "off";
}

export function setNotifSoundEnabled(enabled: boolean) {
  localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
}

/** Campanita de dos notas, generada con Web Audio — no depende de ningún archivo de audio. */
export function playNotifSound() {
  if (!notifSoundEnabled()) return;
  try {
    const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return;
    const ctx = new AudioCtxClass();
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

    setTimeout(() => ctx.close(), 600);
  } catch {
    // Silencioso si el navegador bloquea audio sin interacción previa del usuario.
  }
}
