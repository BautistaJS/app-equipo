"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, Users, Wallet, UsersRound, Ellipsis } from "lucide-react";

/** Resumen va al centro, como el botón "Inicio" elevado de una barra de 5 accesos. */
const ITEMS = [
  { href: "/dashboard/clientes", label: "Clientes", Icon: Users },
  { href: "/dashboard/finanzas", label: "Finanzas", Icon: Wallet },
  { href: "/dashboard", label: "Resumen", Icon: LayoutDashboard, center: true },
  { href: "/dashboard/equipo", label: "Equipo", Icon: UsersRound },
] as const;

const CENTER_INDEX = ITEMS.findIndex((i) => "center" in i && i.center);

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
    const slot = activeIndex >= 0 && activeIndex !== CENTER_INDEX ? slotRefs.current[activeIndex] : null;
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
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/75 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:hidden"
    >
      {indicador && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] h-[3px] rounded-full bg-accent transition-[left,width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ left: indicador.left + indicador.width / 2 - 14, width: 28 }}
        />
      )}
      {ITEMS.map((item, i) => {
        const active = pathname === item.href && !menuOpen;
        const Icon = item.Icon;

        if ("center" in item && item.center) {
          return (
            <Link
              key={item.href}
              ref={(el) => {
                slotRefs.current[i] = el;
              }}
              href={item.href}
              onClick={() => onNavigate?.(item.href)}
              className="flex h-[58px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold"
            >
              <span
                className={`flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full bg-accent text-accent-ink shadow-[var(--shadow-lift)] transition-all duration-200 ${
                  active ? "-translate-y-[15px] scale-105 ring-[3px] ring-accent/25" : "-translate-y-[13px] opacity-90"
                }`}
              >
                <Icon size={24} strokeWidth={2.4} />
              </span>
              <span className={`-mt-2.5 ${active ? "text-accent" : "text-ink-faint"}`}>{item.label}</span>
            </Link>
          );
        }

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
            <Icon size={21} strokeWidth={active ? 2.4 : 2} />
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
