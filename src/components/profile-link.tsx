"use client";

import Link from "next/link";
import { NivelIdCtx } from "@/components/niveles-context";

/** Envuelve un nombre (o avatar+nombre) para que lleve al perfil público de esa persona. */
export default function ProfileLink({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <NivelIdCtx.Provider value={id}>
      <Link href={`/dashboard/perfil/${id}`} className={`transition hover:opacity-70 ${className ?? ""}`}>
        {children}
      </Link>
    </NivelIdCtx.Provider>
  );
}
