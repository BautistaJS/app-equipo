"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, Users, Wallet, UsersRound, Ellipsis } from "lucide-react";

/** Cinco accesos planos; Resumen queda en el centro. La línea de cronometraje marca la pestaña activa. */
const ITEMS = [
  { href: "/dashboard/clientes", label: "Clientes", Icon: Users },
  { href: "/dashboard/finanzas", label: "Finanzas", Icon: Wallet },
  { href: "/dashboard", label: "Resumen", Icon: LayoutDashboard, center: true },
  { href: "/dashboard/equipo", label: "Equipo", Icon: UsersRound },
] as const;

/** Navegación inferior para el pulgar (solo mobile). Se esconde mientras se escribe, para no subir con el teclado. */
export default function BottomNav({
  pathname,
  menuOpen,
  onMore,
  onNavigate,
}: {
  pathname: string;
  menuOpen: boolean;
  onMore: () => void;
  onNavigate?: (href: string) => void;
}) {
  const [typing, setTyping] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const slotRefs = useRef<(HTMLElement | null)[]>([]);
  const [indicador, setIndicador] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => {
    const isField = (t: EventTarget | null) =>
      t instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) && t.getAttribute("type") !== "checkbox";
    const onIn = (e: FocusEvent) => isField(e.target) && setTyping(true);
    const onOut = () => setTyping(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  const enSecundaria = !ITEMS.some((i) => i.href === pathname);
  const activeIndex = menuOpen ? -1 : enSecundaria ? ITEMS.length : ITEMS.findIndex((i) => i.href === pathname);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const slot = activeIndex >= 0 ? slotRefs.current[activeIndex] : null;
    if (!nav || !slot) {
      setIndicador(null);
      return;
    }
    function medir() {
      const navRect = nav!.getBoundingClientRect();
      const slotRect = slot!.getBoundingClientRect();
      setIndicador({ left: slotRect.left - navRect.left, width: slotRect.width });
    }
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [activeIndex]);

  if (typing) return null;

  return (
    <nav
      ref={navRef}
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      {indicador && (
        <span
          aria-hidden="true"
          className="bnav-indicador pointer-events-none"
          style={{ left: 0, width: 36, transform: `translateX(${indicador.left + indicador.width / 2 - 18}px)` }}
        />
      )}
      {ITEMS.map((item, i) => {
        const active = pathname === item.href && !menuOpen;
        const Icon = item.Icon;

        return (
          <Link
            key={item.href}
            ref={(el) => {
              slotRefs.current[i] = el;
            }}
            href={item.href}
            onClick={() => onNavigate?.(item.href)}
            className={`flex h-[58px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              active ? "text-accent" : "text-ink-faint"
            }`}
          >
            <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
            {item.label}
          </Link>
        );
      })}
      <button
        ref={(el) => {
          slotRefs.current[ITEMS.length] = el;
        }}
        type="button"
        onClick={onMore}
        aria-label="Más opciones"
        className={`flex h-[58px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
          menuOpen || enSecundaria ? "text-accent" : "text-ink-faint"
        }`}
      >
        <Ellipsis size={21} strokeWidth={2} />
        Más
      </button>
    </nav>
  );
}
