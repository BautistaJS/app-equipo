"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AvatarUpload from "@/components/avatar-upload";

const NAV = [
  { href: "/dashboard", label: "Resumen" },
  { href: "/dashboard/finanzas", label: "Finanzas" },
  { href: "/dashboard/rendimiento", label: "Rendimiento anual" },
  { href: "/dashboard/clientes", label: "Clientes" },
  { href: "/dashboard/equipo", label: "Equipo" },
];

function NavLinks({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition ${
              active ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-surface-2 hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function DashboardShell({
  userId,
  nombre,
  avatarUrl,
  children,
}: {
  userId: string;
  nombre: string;
  avatarUrl: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [avatar, setAvatar] = useState(avatarUrl);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const userBlock = (
    <div className="flex items-center gap-2.5">
      <AvatarUpload userId={userId} nombre={nombre} url={avatar} size={30} onUploaded={setAvatar} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-semibold">{nombre}</div>
        <button type="button" onClick={handleSignOut} className="text-[11px] font-semibold text-accent">
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* Barra superior — solo mobile/tablet */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 flex-none items-center justify-center rounded-[8px] bg-accent font-display text-[15px] font-bold text-accent-ink">
            C
          </div>
          <h1 className="font-display text-[16px] font-semibold">Cartera en Equipo</h1>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="icon-btn"
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
        >
          {menuOpen ? "✕" : "☰"}
        </button>
      </div>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-20 bg-black/40 md:hidden"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-0 top-[57px] z-30 max-h-[calc(100vh-57px)] overflow-y-auto border-b border-line bg-surface p-4 shadow-[var(--shadow)] md:hidden">
            <NavLinks pathname={pathname} onNavigate={() => setMenuOpen(false)} />
            <div className="mt-3.5 border-t border-line pt-3.5">{userBlock}</div>
          </div>
        </>
      )}

      <div className="flex">
        {/* Sidebar — solo desktop */}
        <aside className="sticky top-0 hidden h-screen w-[232px] flex-none flex-col border-r border-line bg-surface p-4 md:flex">
          <div className="mb-4 border-b border-line pb-5 px-2">
            <div className="mb-2.5 flex h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-accent font-display text-[17px] font-bold text-accent-ink">
              C
            </div>
            <h1 className="font-display text-[19px] font-semibold">Cartera en Equipo</h1>
          </div>

          <NavLinks pathname={pathname} />

          <div className="mt-auto border-t border-line pt-3.5">{userBlock}</div>
        </aside>

        <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 md:px-10 md:py-8">{children}</main>
      </div>
    </div>
  );
}
