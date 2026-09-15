"use client";

import { useRef, useState } from "react";

const UNDO_MS = 5000;

/**
 * Borrado con "deshacer": el estado local se actualiza al toque (la fila
 * desaparece), pero el borrado real en la base recién se ejecuta pasados
 * UNDO_MS — si el usuario toca "Deshacer" antes, se cancela y se restaura
 * la fila. Solo un borrado pendiente a la vez: si llega uno nuevo, el
 * anterior se confirma de inmediato (no se pierde silenciosamente).
 */
export function useUndoDelete() {
  const [toast, setToast] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmRef = useRef<(() => void | Promise<void>) | null>(null);
  const restoreRef = useRef<(() => void) | null>(null);

  function flushPending() {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      confirmRef.current?.();
    }
    confirmRef.current = null;
    restoreRef.current = null;
  }

  function scheduleDelete(label: string, onConfirm: () => void | Promise<void>, onRestore: () => void) {
    flushPending();
    setToast(label);
    confirmRef.current = onConfirm;
    restoreRef.current = onRestore;
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      const fn = confirmRef.current;
      confirmRef.current = null;
      restoreRef.current = null;
      setToast(null);
      fn?.();
    }, UNDO_MS);
  }

  function undo() {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    confirmRef.current = null;
    const restore = restoreRef.current;
    restoreRef.current = null;
    setToast(null);
    restore?.();
  }

  return { toast, scheduleDelete, undo };
}
