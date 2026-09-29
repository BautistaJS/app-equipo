"use client";

import { createContext, useCallback, useContext, useState } from "react";

type ToastType = "success" | "error" | "info";
type ToastItem = { id: number; message: string; type: ToastType; closing?: boolean };

const TOAST_EXIT_MS = 180;

const ToastCtx = createContext<((message: string, type?: ToastType) => void) | null>(null);

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast debe usarse dentro de <ToastProvider>");
  return ctx;
}

let nextId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, type: ToastType = "success") => {
    window.dispatchEvent(new CustomEvent("app-toast", { detail: type }));
    const id = nextId++;
    setItems((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setItems((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
      setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== id));
      }, TOAST_EXIT_MS);
    }, 5000);
  }, []);

  return (
    <ToastCtx.Provider value={notify}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-1.5 px-4 md:left-auto md:right-4 md:items-end">
        {items.map((t, i) => {
          // Mazo de cartas (Things 3 / stack de iOS): el más nuevo queda al frente,
          // los anteriores se ven más chicos/opacos detrás — en vez de una columna plana.
          const depth = Math.min(3, items.length - 1 - i);
          return (
          <div
            key={t.id}
            className="toast-stack pointer-events-auto"
            style={{
              transform: `scale(${1 - depth * 0.05}) translateY(${-depth * 4}px)`,
              opacity: 1 - depth * 0.22,
              zIndex: 100 - depth,
            }}
          >
            <div
              className={`flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] shadow-[var(--shadow-lift)] ${
                t.closing ? "toast-exit" : "modal-panel"
              }`}
            >
              <span
                className="h-1.5 w-1.5 flex-none rounded-full"
                style={{
                  background:
                    t.type === "success" ? "var(--success)" : t.type === "error" ? "var(--danger)" : "var(--accent)",
                }}
              />
              {t.message}
            </div>
          </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}
