/** Cola local (localStorage) para no perder altas hechas sin conexión. */

export type QueuedRow = Record<string, unknown> & { _localId: string; _queuedAt: number };

function key(table: string) {
  return `offline-queue-${table}`;
}

export function getQueue(table: string): QueuedRow[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key(table)) || "[]");
  } catch {
    return [];
  }
}

function setQueue(table: string, rows: QueuedRow[]) {
  localStorage.setItem(key(table), JSON.stringify(rows));
}

export function enqueue(table: string, payload: Record<string, unknown>): QueuedRow {
  const item: QueuedRow = {
    ...payload,
    _localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    _queuedAt: Date.now(),
  };
  setQueue(table, [...getQueue(table), item]);
  return item;
}

export function removeFromQueue(table: string, localId: string) {
  setQueue(
    table,
    getQueue(table).filter((r) => r._localId !== localId),
  );
}

export function queueLength(table: string) {
  return getQueue(table).length;
}
