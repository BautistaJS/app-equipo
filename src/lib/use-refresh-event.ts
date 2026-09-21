import { useEffect, useRef } from "react";

export const EVENTO_REFRESCAR = "app-refresh";

/** La pantalla recarga sus datos cuando el usuario tira hacia abajo para refrescar. */
export function useRefreshEvent(fn: () => unknown) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const h = () => {
      ref.current();
    };
    window.addEventListener(EVENTO_REFRESCAR, h);
    return () => window.removeEventListener(EVENTO_REFRESCAR, h);
  }, []);
}
