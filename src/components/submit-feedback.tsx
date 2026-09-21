"use client";

import { useEffect } from "react";

const MAX_MS = 3500;

/**
 * Feedback de guardado para todos los formularios: al enviar, el botón muestra un
 * spinner; cuando la acción responde con un aviso (toast) pasa a un tilde si salió bien.
 * Si nadie avisa nada en unos segundos, vuelve a su estado normal. También aplica a
 * cualquier botón con data-feedback (para acciones por click, como "Confirmar").
 */
export default function SubmitFeedback() {
  useEffect(() => {
    let activo: { btn: HTMLElement; timer: number } | null = null;

    function limpiar(estado?: "done") {
      if (!activo) return;
      window.clearTimeout(activo.timer);
      const { btn } = activo;
      activo = null;
      if (estado === "done") {
        btn.setAttribute("data-fb", "done");
        window.setTimeout(() => btn.removeAttribute("data-fb"), 1300);
      } else {
        btn.removeAttribute("data-fb");
      }
    }

    function empezar(btn: HTMLElement | null) {
      if (!btn || !btn.matches(".btn-primary")) return;
      limpiar();
      btn.setAttribute("data-fb", "busy");
      activo = { btn, timer: window.setTimeout(() => limpiar(), MAX_MS) };
    }

    const onSubmit = (e: Event) => empezar((e as SubmitEvent).submitter as HTMLElement | null);
    const onClick = (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-feedback]");
      if (b) empezar(b);
    };
    const onToast = (e: Event) => limpiar((e as CustomEvent<string>).detail === "error" ? undefined : "done");

    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("app-toast", onToast);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("app-toast", onToast);
    };
  }, []);

  return null;
}
