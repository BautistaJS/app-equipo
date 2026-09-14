"use client";

import { useState } from "react";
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

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-[232px] flex-none flex-col border-r border-line bg-surface p-4">
        <div className="mb-4 border-b border-line pb-5 px-2">
          <div className="mb-2.5 flex h-[34px] w-[34px] items-center justify-center rounded-[9px] bg-accent font-display text-[17px] font-bold text-accent-ink">
            C
          </div>
          <h1 className="font-display text-[19px] font-semibold">Cartera en Equipo</h1>
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition ${
                  active ? "bg-accent-soft text-accent" : "text-ink-soft hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex items-center gap-2.5 border-t border-line pt-3.5">
          <AvatarUpload userId={userId} nombre={nombre} url={avatar} size={30} onUploaded={setAvatar} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-semibold">{nombre}</div>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-[11px] font-semibold text-accent"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-10 py-8">{children}</main>
    </div>
  );
}
