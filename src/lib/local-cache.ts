/**
 * Caché de solo lectura en localStorage: la última respuesta buena de cada pantalla, para que
 * abra al instante con eso mientras se actualiza en segundo plano — y para que, si la red falla
 * a mitad de carga, la pantalla no quede vacía sino mostrando lo último que sí se pudo traer.
 */
const PREFIX = "nl_cache_v1_";

export function loadCache<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveCache(key: string, data: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(data));
  } catch {
    // Cuota llena o storage bloqueado (modo privado, etc.) — no es grave, simplemente no cachea.
  }
}
