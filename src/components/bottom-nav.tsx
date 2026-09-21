"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, Users, Wallet, UsersRound, Ellipsis } from "lucide-react";

const ITEMS = [
  { href: "/dashboard", label: "Resumen", Icon: LayoutDashboard },
  { href: "/dashboard/clientes", label: "Clientes", Icon: Users },
  { href: "/dashboard/finanzas", label: "Finanzas", Icon: Wallet },
  { href: "/dashboard/equipo", label: "Equipo", Icon: UsersRound },
];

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

  if (typing) return null;
  const enSecundaria = !ITEMS.some((i) => i.href === pathname);

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/75 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:hidden"
    >
      {ITEMS.map(({ href, label, Icon }) => {
        const active = pathname === href && !menuOpen;
        return (
          <Link
            key={href}
            href={href}
            onClick={() => onNavigate?.(href)}
            className={`flex h-[58px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              active ? "text-accent" : "text-ink-faint"
            }`}
          >
            <Icon size={21} strokeWidth={active ? 2.4 : 2} />
            {label}
          </Link>
        );
      })}
      <button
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
