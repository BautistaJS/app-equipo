"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Cliente, Profile } from "@/lib/database.types";
import Avatar from "@/components/avatar";
import ScrollEdgeBlur from "@/components/scroll-edge-blur";

type Item = {
  id: string;
  kind: "nav" | "cliente" | "miembro" | "accion";
  label: string;
  sub?: string;
  href?: string;
  run?: () => void;
};

const KIND_LABEL: Record<Item["kind"], string> = {
  nav: "Ir a",
  accion: "Acciones",
  cliente: "Clientes",
  miembro: "Equipo",
};

const NAV_ITEMS: Item[] = [
  { id: "nav-resumen", kind: "nav", label: "Resumen", href: "/dashboard" },
  { id: "nav-finanzas", kind: "nav", label: "Finanzas", href: "/dashboard/finanzas" },
  { id: "nav-rendimiento", kind: "nav", label: "Rendimiento anual", href: "/dashboard/rendimiento" },
  { id: "nav-clientes", kind: "nav", label: "Clientes", href: "/dashboard/clientes" },
  { id: "nav-exness", kind: "nav", label: "Sincronización Exness", href: "/dashboard/exness" },
  { id: "nav-equipo", kind: "nav", label: "Equipo", href: "/dashboard/equipo" },
  { id: "nav-calendario", kind: "nav", label: "Calendario", href: "/dashboard/calendario" },
  { id: "nav-perfil", kind: "nav", label: "Perfil", href: "/dashboard/perfil" },
];

export default function GlobalSearch() {
  const supabase = createClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [miembros, setMiembros] = useState<Profile[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(0);
  const [temaOscuro, setTemaOscuro] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKeydown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeydown);
    window.addEventListener("open-global-search", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeydown);
      window.removeEventListener("open-global-search", onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const guardado = localStorage.getItem("theme");
    const oscuro =
      guardado === "dark" || (guardado !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setTemaOscuro(oscuro);
    setTimeout(() => inputRef.current?.focus(), 10);
    if (!loaded) {
      (async () => {
        const [{ data: c }, { data: m }] = await Promise.all([
          supabase.from("clientes").select("*").order("fecha", { ascending: false }).limit(500),
          supabase.from("profiles").select("*").order("nombre"),
        ]);
        setClientes(c ?? []);
        setMiembros(m ?? []);
        setLoaded(true);
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const clienteItems: Item[] = clientes
      .filter(
        (c) =>
          !q ||
          c.nombre.toLowerCase().includes(q) ||
          String(c.cuenta || "").toLowerCase().includes(q) ||
          String(c.email || "").toLowerCase().includes(q),
      )
      .slice(0, 8)
      .map((c) => ({
        id: `cliente-${c.id}`,
        kind: "cliente" as const,
        label: c.nombre,
        sub: c.cuenta ? `Cuenta ${c.cuenta}` : c.email || "Cliente",
        href: `/dashboard/clientes?q=${encodeURIComponent(c.nombre)}`,
      }));

    const miembroItems: Item[] = miembros
      .filter((m) => !q || m.nombre.toLowerCase().includes(q))
      .slice(0, 5)
      .map((m) => ({
        id: `miembro-${m.id}`,
        kind: "miembro" as const,
        label: m.nombre,
        sub: "Miembro del equipo",
        href: "/dashboard/equipo",
      }));

    const navItems = NAV_ITEMS.filter((n) => !q || n.label.toLowerCase().includes(q));

    const accionesBase: Item[] = [
      {
        id: "accion-nuevo-cliente",
        kind: "accion",
        label: "Nuevo cliente",
        sub: "Cargar rápido",
        run: () => window.dispatchEvent(new CustomEvent("quick-add-open", { detail: "cliente" })),
      },
      {
        id: "accion-nuevo-gasto",
        kind: "accion",
        label: "Registrar gasto",
        sub: "Cargar rápido",
        run: () => window.dispatchEvent(new CustomEvent("quick-add-open", { detail: "gasto" })),
      },
      {
        id: "accion-nuevo-ingreso",
        kind: "accion",
        label: "Registrar ingreso",
        sub: "Cargar rápido",
        run: () => window.dispatchEvent(new CustomEvent("quick-add-open", { detail: "ingreso" })),
      },
      {
        id: "accion-tema",
        kind: "accion",
        label: temaOscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro",
        sub: "Apariencia",
        run: () => {
          const next = temaOscuro ? "light" : "dark";
          document.documentElement.setAttribute("data-theme", next);
          localStorage.setItem("theme", next);
        },
      },
      {
        id: "accion-cerrar-sesion",
        kind: "accion",
        label: "Cerrar sesión",
        sub: "Salir de la cuenta",
        run: () => {
          supabase.auth.signOut().then(() => {
            router.push("/login");
            router.refresh();
          });
        },
      },
    ];
    const accionItems = accionesBase.filter((a) => !q || a.label.toLowerCase().includes(q));

    return [...navItems, ...accionItems, ...clienteItems, ...miembroItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, clientes, miembros, temaOscuro]);

  function go(item: Item) {
    setOpen(false);
    if (item.run) {
      item.run();
      return;
    }
    if (item.href) router.push(item.href);
  }

  function onKeyDownInput(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[active]) go(results[active]);
    }
  }

  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[70] flex items-start justify-center bg-black/45 p-4 pt-[12vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="modal-panel w-full max-w-[480px] overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-lift)]">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDownInput}
          placeholder="Buscar o hacer algo: cliente, sección, acción…"
          className="w-full border-b border-line bg-transparent px-4 py-3.5 text-[15px] outline-none"
        />
        <div ref={scrollRef} className="max-h-[340px] overflow-y-auto p-1.5">
          <ScrollEdgeBlur targetRef={scrollRef} />
          {results.length === 0 ? (
            <p className="p-4 text-center text-[13px] text-ink-faint">Sin resultados.</p>
          ) : (
            results.map((item, i) => (
              <div key={item.id}>
                {(i === 0 || results[i - 1].kind !== item.kind) && (
                  <div className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wide text-ink-faint first:pt-1.5">
                    {KIND_LABEL[item.kind]}
                  </div>
                )}
                <button
                  onClick={() => go(item)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] ${
                    i === active ? "bg-accent-soft text-accent" : "text-ink"
                  }`}
                >
                  {item.kind === "nav" && <span className="flex-none text-[13px]">→</span>}
                  {item.kind === "accion" && <span className="flex-none text-[13px]">⚡</span>}
                  {item.kind === "cliente" && <span className="flex-none text-[13px]">👤</span>}
                  {item.kind === "miembro" && (
                    <Avatar nombre={item.label} url={null} size={18} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{item.label}</span>
                    {item.sub && <span className="block truncate text-[12px] text-ink-faint">{item.sub}</span>}
                  </span>
                </button>
              </div>
            ))
          )}
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[11px] text-ink-faint">
          <span>↑↓ para navegar · Enter para elegir</span>
          <span>Esc para cerrar</span>
        </div>
      </div>
    </div>
  );
}
