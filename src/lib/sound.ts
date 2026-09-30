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

type Nota = { f: number; t: number; d: number; v: number; tipo?: OscillatorType };

/** Toca una secuencia de notas con Web Audio (sin archivos). Toda la familia de sonidos está en La mayor. */
function tocar(notas: Nota[]) {
  if (!notifSoundEnabled()) return;
  try {
    const AudioCtxClass = getAudioCtxClass();
    if (!AudioCtxClass) return;
    const ctx = sharedCtx ?? new AudioCtxClass();
    if (ctx.state === "suspended") {
      // resume() es async — si no se espera, las notas programadas contra un
      // contexto todavía suspendido pueden quedar mudas (el navegador las
      // descarta en vez de esperar a que arranque). Reintentamos una vez resuelto.
      ctx.resume().then(() => sonar(ctx, notas));
      return;
    }
    sonar(ctx, notas);
  } catch {
    // Silencioso si el navegador bloquea audio sin interacción previa del usuario.
  }
}

function sonar(ctx: AudioContext, notas: Nota[]) {
  try {
    const now = ctx.currentTime;
    let fin = 0;
    for (const n of notas) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.tipo ?? "sine";
      osc.frequency.value = n.f;
      gain.gain.setValueAtTime(0, now + n.t);
      gain.gain.linearRampToValueAtTime(n.v, now + n.t + Math.min(0.02, n.d / 3));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.05);
      fin = Math.max(fin, n.t + n.d);
    }
    if (ctx !== sharedCtx) setTimeout(() => ctx.close(), (fin + 0.3) * 1000);
  } catch {
    // Silencioso si el navegador bloquea audio sin interacción previa del usuario.
  }
}

/** Chime de apertura: dos notas breves y limpias (La mayor) — como el sonido de
 * arranque de cualquier app de marca, sincronizado con el splash al abrir. */
export function playSplash() {
  tocar([
    { f: 1318.5, t: 0, d: 0.28, v: 0.11, tipo: "triangle" },
    { f: 2637, t: 0.05, d: 0.5, v: 0.05, tipo: "sine" },
  ]);
}

/** Sonido de marca: arpegio ascendente de tres notas (La mayor) — "crecimiento". Avisos y notificaciones. */
export function playNotifSound() {
  tocar([
    { f: 880, t: 0, d: 0.16, v: 0.16 },
    { f: 1108.7, t: 0.09, d: 0.16, v: 0.14 },
    { f: 1318.5, t: 0.18, d: 0.42, v: 0.14 },
    { f: 2637, t: 0.18, d: 0.3, v: 0.03 },
  ]);
}

/** Cliente calificado: caja registradora — golpe metálico ("cha"), timbre brillante que sostiene ("ching") y monedas — en la misma familia (La mayor) que el resto de los sonidos de marca. */
export function playCalificado() {
  tocar([
    // "cha": golpe metálico — dos frecuencias muy cercanas laten como una campana
    { f: 1760, t: 0, d: 0.14, v: 0.15, tipo: "triangle" },
    { f: 1774, t: 0, d: 0.14, v: 0.1, tipo: "triangle" },
    // "ching": el timbre brillante que sostiene
    { f: 2637, t: 0.1, d: 0.55, v: 0.14, tipo: "triangle" },
    { f: 2652, t: 0.1, d: 0.55, v: 0.09, tipo: "triangle" },
    // monedas: tintineo agudo ascendente
    { f: 3520, t: 0.18, d: 0.06, v: 0.05, tipo: "square" },
    { f: 4435, t: 0.24, d: 0.06, v: 0.045, tipo: "square" },
    { f: 5274, t: 0.3, d: 0.09, v: 0.035, tipo: "square" },
  ]);
}

/** Subida de nivel: fanfarria ascendente que termina en un acorde de La mayor sostenido. */
export function playNivel() {
  tocar([
    { f: 880, t: 0, d: 0.2, v: 0.14 },
    { f: 1108.7, t: 0.14, d: 0.2, v: 0.14 },
    { f: 1318.5, t: 0.28, d: 0.2, v: 0.14 },
    { f: 1760, t: 0.42, d: 1.1, v: 0.14 },
    { f: 1108.7, t: 0.42, d: 1.1, v: 0.08 },
    { f: 1318.5, t: 0.42, d: 1.1, v: 0.08 },
    { f: 3520, t: 0.42, d: 0.6, v: 0.025 },
  ]);
}

/** Silbido breve al cruzar de sección (coherente con el brillo diagonal de la
 * transición de página) — un barrido de frecuencia, no notas fijas como el resto. */
export function playWhoosh() {
  if (!notifSoundEnabled()) return;
  try {
    const AudioCtxClass = getAudioCtxClass();
    if (!AudioCtxClass) return;
    const ctx = sharedCtx ?? new AudioCtxClass();
    if (ctx.state === "suspended") {
      ctx.resume().then(() => sonarWhoosh(ctx));
      return;
    }
    sonarWhoosh(ctx);
  } catch {
    // Silencioso si el navegador bloquea audio sin interacción previa del usuario.
  }
}

function sonarWhoosh(ctx: AudioContext) {
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1600, now + 0.22);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    if (ctx !== sharedCtx) setTimeout(() => ctx.close(), 600);
  } catch {
    // Silencioso si el navegador bloquea audio sin interacción previa del usuario.
  }
}

/** Cierre de mes: un acorde de La mayor que se abre despacio y cierra con una nota alta. */
export function playCierreMes() {
  tocar([
    { f: 440, t: 0, d: 1.6, v: 0.1 },
    { f: 554.4, t: 0.15, d: 1.5, v: 0.09 },
    { f: 659.3, t: 0.3, d: 1.4, v: 0.09 },
    { f: 880, t: 0.45, d: 1.3, v: 0.09 },
    { f: 1760, t: 1.05, d: 0.7, v: 0.07 },
  ]);
}
