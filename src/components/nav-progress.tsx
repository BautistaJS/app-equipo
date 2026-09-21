"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** Barra fina arriba que arranca al tocar un link interno y termina cuando cambia la ruta. */
export default function NavProgress() {
  const pathname = usePathname();
  const [on, setOn] = useState(false);

  useEffect(() => {
    setOn(false);
  }, [pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest("a");
      const href = a?.getAttribute("href");
      if (href && href.startsWith("/dashboard") && href !== window.location.pathname) setOn(true);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!on) return null;
  return <div className="nav-progress" aria-hidden="true" />;
}
