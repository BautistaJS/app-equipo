"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Notificacion } from "@/lib/database.types";
import { fmtDate } from "@/lib/utils";
import { notifyPush } from "@/lib/push";
import Avatar from "@/components/avatar";
import AvatarUpload from "@/components/avatar-upload";
import NotificationBell from "@/components/notification-bell";
import ThemeToggle from "@/components/theme-toggle";
import GlobalSearch from "@/components/global-search";
import { ToastProvider } from "@/components/toast-provider";
import { OnlinePresenceProvider, useOnlinePresence } from "@/components/online-presence";
import LiveNotificationToast from "@/components/live-notification-toast";
import OfflineBanner from "@/components/offline-banner";
import CelebrationToast from "@/components/celebration-toast";
import StreakCountdownBanner from "@/components/streak-countdown-banner";
import QuickAddFab from "@/components/quick-add-fab";
import BrandSplash from "@/components/brand-splash";
import { NivelesProvider } from "@/components/niveles-context";
import Tooltip from "@/components/tooltip";
import RippleEffect from "@/components/ripple-effect";
import PullToRefresh from "@/components/pull-to-refresh";
import NivelUpWatcher from "@/components/nivel-up-watcher";
import HitosWatcher from "@/components/hitos-watcher";
import LogroGrande from "@/components/logro-grande";
import CambioMesWatcher from "@/components/cambio-mes-watcher";
import FaviconNivel from "@/components/favicon-nivel";
import TutorialPopup from "@/components/tutorial-popup";
import NavProgress from "@/components/nav-progress";
import PageSweep from "@/components/page-sweep";
import CardGlowTracker from "@/components/card-glow-tracker";
import BottomNav from "@/components/bottom-nav";
import SubmitFeedback from "@/components/submit-feedback";
import { primeNotifSound } from "@/lib/sound";
import Wordmark, { WordmarkIcon, WordmarkText } from "@/components/wordmark";
import FondoParallax from "@/components/fondo-parallax";
import {
  LayoutDashboard,
  Wallet,
  TrendingUp,
  Users,
  UsersRound,
  CalendarDays,
  UserCircle,
  ShieldCheck,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
} from "lucide-react";

const DIAS_CLIENTE_VIEJO = 45;

const NAV = [
  { href: "/dashboard", label: "Resumen", Icon: LayoutDashboard, destacado: true },
  { href: "/dashboard/clientes", label: "Clientes", Icon: Users, destacado: true },
  { href: "/dashboard/finanzas", label: "Finanzas", Icon: Wallet, destacado: true },
  { href: "/dashboard/exness", label: "Exness", Icon: RefreshCw, destacado: false },
  { href: "/dashboard/equipo", label: "Equipo", Icon: UsersRound, destacado: true },
  { href: "/dashboard/rendimiento", label: "Rendimiento anual", Icon: TrendingUp, destacado: false },
  { href: "/dashboard/calendario", label: "Calendario", Icon: CalendarDays, destacado: false },
  { href: "/dashboard/perfil", label: "Perfil", Icon: UserCircle, destacado: false },
];

const NAV_ADMIN = { href: "/dashboard/admin", label: "Admin", Icon: ShieldCheck, destacado: false };

function NavLinks({
  pathname,
  isAdmin,
  onNavigate,
  iconOnly,
}: {
  pathname: string;
  isAdmin: boolean;
  onNavigate?: (href: string) => void;
  /** Riel plegado: solo el ícono, centrado, sin la etiqueta. */
  iconOnly?: boolean;
}) {
  const items = isAdmin ? [...NAV, NAV_ADMIN] : NAV;
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  const [animar, setAnimar] = useState(false);

  // Fondo del ítem activo que se desliza de uno a otro (como el menú de Linear).
  useLayoutEffect(() => {
    function medir() {
      const el = linkRefs.current[pathname];
      setPill(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    }
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [pathname, iconOnly, isAdmin]);

  useEffect(() => {
    const t = requestAnimationFrame(() => setAnimar(true));
    return () => cancelAnimationFrame(t);
  }, []);

  // Magnetismo estilo Dock de macOS: el ítem bajo el cursor (y sus vecinos, con menos
  // fuerza) se agranda levemente. Solo mouse — en touch no hay hover continuo.
  function onMouseMove(e: React.MouseEvent) {
    if (window.matchMedia?.("(pointer: coarse), (prefers-reduced-motion: reduce)").matches) return;
    for (const el of Object.values(linkRefs.current)) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const dist = Math.abs(e.clientY - (r.top + r.height / 2));
      const escala = 1 + Math.max(0, 1 - dist / 65) * 0.12;
      el.style.transform = `scale(${escala.toFixed(3)})`;
    }
  }
  function onMouseLeaveNav() {
    for (const el of Object.values(linkRefs.current)) {
      if (el) el.style.transform = "";
    }
  }

  return (
    <nav ref={navRef} onMouseMove={onMouseMove} onMouseLeave={onMouseLeaveNav} className="relative flex flex-col gap-0.5">
      {pill && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 rounded-lg bg-accent-soft ${
            animar ? "transition-[transform,height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]" : ""
          }`}
          style={{ top: 0, height: pill.height, transform: `translateY(${pill.top}px)` }}
        />
      )}
      {items.map((item) => {
        const active = pathname === item.href;
        const Icon = item.Icon;
        return (
          <Link
            key={item.href}
            ref={(el) => {
              linkRefs.current[item.href] = el;
            }}
            href={item.href}
            onClick={() => onNavigate?.(item.href)}
            title={iconOnly ? item.label : undefined}
            className={`nav-link-magnet relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
              iconOnly ? "justify-center px-0" : ""
            } ${
              active
                ? "text-accent"
                : item.destacado
                  ? "text-gold hover:bg-surface-2"
                  : "text-ink-soft hover:bg-surface-2 hover:text-ink"
            }`}
          >
            <Icon size={16} strokeWidth={2} className="flex-none" />
            {!iconOnly && item.label}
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
  isAdmin,
  children,
}: {
  userId: string;
  nombre: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [avatar, setAvatar] = useState(avatarUrl);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      setSidebarCollapsed(localStorage.getItem("sidebar_collapsed") === "1");
    } catch {}
  }, []);

  function toggleSidebar() {
    setSidebarCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem("sidebar_collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  }
  const [notifs, setNotifs] = useState<Notificacion[]>([]);
  const scanned = useRef(false);

  const [pending, setPending] = useState<string | null>(null);
  const activePath = pending ?? pathname;

  useEffect(() => {
    setMenuOpen(false);
    setPending(null);
  }, [pathname]);

  async function loadNotifs() {
    const { data } = await supabase
      .from("notificaciones")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30);
    setNotifs(data ?? []);
  }

  async function scanClientesViejos() {
    const { data: pendientes } = await supabase
      .from("clientes")
      .select("id,nombre,fecha")
      .eq("owner_id", userId)
      .eq("calificado", false)
      .eq("inactivo", false)
      .not("fecha", "is", null);
    if (!pendientes || pendientes.length === 0) return;

    const umbral = Date.now() - DIAS_CLIENTE_VIEJO * 24 * 60 * 60 * 1000;
    const viejos = pendientes.filter((c) => c.fecha && new Date(c.fecha + "T00:00:00").getTime() < umbral);
    if (viejos.length === 0) return;

    const { data: existentes } = await supabase
      .from("notificaciones")
      .select("cliente_id")
      .eq("owner_id", userId)
      .eq("tipo", "cliente_viejo")
      .in(
        "cliente_id",
        viejos.map((c) => c.id),
      );
    const yaNotificados = new Set((existentes ?? []).map((n) => n.cliente_id));
    const nuevos = viejos.filter((c) => !yaNotificados.has(c.id));
    if (nuevos.length === 0) return;

    await supabase.from("notificaciones").insert(
      nuevos.map((c) => ({
        owner_id: userId,
        tipo: "cliente_viejo",
        titulo: "Cliente sin calificar hace tiempo",
        cuerpo: `${c.nombre} sigue sin calificar desde ${fmtDate(c.fecha)} — hace más de ${DIAS_CLIENTE_VIEJO} días.`,
        cliente_id: c.id,
      })),
    );

    const titulo =
      nuevos.length === 1 ? "1 cliente sin calificar hace tiempo" : `${nuevos.length} clientes sin calificar hace tiempo`;
    const cuerpo =
      nuevos.length === 1
        ? `${nuevos[0].nombre} sigue sin calificar hace más de ${DIAS_CLIENTE_VIEJO} días.`
        : `${nuevos.map((c) => c.nombre).join(", ")} siguen sin calificar hace más de ${DIAS_CLIENTE_VIEJO} días.`;
    await notifyPush("self", titulo, cuerpo, "/dashboard/clientes");
  }

  useEffect(() => {
    if (scanned.current) return;
    scanned.current = true;
    (async () => {
      await scanClientesViejos();
      await loadNotifs();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unreadCount = notifs.filter((n) => !n.leido).length;
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unreadCount > 0) nav.setAppBadge?.(unreadCount).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});
  }, [notifs]);

  // Contador de no leídas en el título de la pestaña (como Gmail/Slack) — solo
  // mientras la pestaña perdió el foco, para traer a la gente de vuelta sin sonido.
  useEffect(() => {
    const tituloBase = document.title.replace(/^\(\d+\)\s*/, "");
    function actualizar() {
      const unreadCount = notifs.filter((n) => !n.leido).length;
      document.title = document.hasFocus() || unreadCount === 0 ? tituloBase : `(${unreadCount}) ${tituloBase}`;
    }
    actualizar();
    window.addEventListener("focus", actualizar);
    window.addEventListener("blur", actualizar);
    return () => {
      window.removeEventListener("focus", actualizar);
      window.removeEventListener("blur", actualizar);
      document.title = tituloBase;
    };
  }, [notifs]);

  useEffect(() => {
    function unlock() {
      primeNotifSound();
    }
    document.addEventListener("pointerdown", unlock, { once: true });
    document.addEventListener("keydown", unlock, { once: true });
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    function alEnfocar(e: FocusEvent) {
      const t = e.target;
      if (!(t instanceof HTMLElement) || !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (window.matchMedia("(min-width: 768px)").matches) return;
      window.setTimeout(() => t.scrollIntoView({ block: "center", behavior: "smooth" }), 320);
    }
    document.addEventListener("focusin", alEnfocar);
    return () => document.removeEventListener("focusin", alEnfocar);
  }, []);

  async function markRead(id: string) {
    setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, leido: true } : n)));
    await supabase.from("notificaciones").update({ leido: true }).eq("id", id);
  }

  async function markAllRead() {
    const unreadIds = notifs.filter((n) => !n.leido).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifs((prev) => prev.map((n) => ({ ...n, leido: true })));
    await supabase.from("notificaciones").update({ leido: true }).in("id", unreadIds);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const userBlock = (
    <div className="flex items-center gap-2.5">
      <AvatarUpload userId={userId} nombre={nombre} url={avatar} size={30} onUploaded={setAvatar} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Link href="/dashboard/perfil" className="truncate text-[13px] font-semibold hover:underline">
            {nombre}
          </Link>
          {isAdmin && (
            <span className="etiqueta-cinta flex-none bg-accent-soft py-0.5 text-[11px] font-bold uppercase tracking-wide text-accent">
              Admin
            </span>
          )}
        </div>
        <button type="button" onClick={handleSignOut} className="text-[11px] font-semibold text-accent">
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <ToastProvider>
    <OnlinePresenceProvider userId={userId} nombre={nombre} avatarUrl={avatar}>
    <NivelesProvider meId={userId}>
    <div className="min-h-screen">
      <FondoParallax />
      {/* Filtro de rugosidad para .borde-trazo (bordes con textura de pincel) — se define una sola vez acá. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id="trazo-rugoso">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      {/* Barra superior — solo mobile/tablet */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/75 px-4 py-3 backdrop-blur-xl backdrop-saturate-150 md:hidden">
        <Wordmark size="sm" />
        <div className="flex items-center gap-1">
          <Tooltip label="Buscar">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("open-global-search"))}
              className="icon-btn"
              aria-label="Buscar"
            >
              <Search size={16} strokeWidth={2} />
            </button>
          </Tooltip>
          <ThemeToggle />
          <NotificationBell userId={userId} notifs={notifs} onMarkRead={markRead} onMarkAllRead={markAllRead} />
        </div>
      </div>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-[38] bg-black/40 md:hidden"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="modal-panel fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-[39] max-h-[70dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-4 shadow-[var(--shadow-lift)] md:hidden">
            <OnlineStrip excludeId={userId} />
            <NavLinks pathname={activePath} isAdmin={isAdmin} onNavigate={(href) => { setPending(href); setMenuOpen(false); }} />
            <div className="mt-3.5 border-t border-line pt-3.5">{userBlock}</div>
          </div>
        </>
      )}

      <div className="flex">
        {/* Sidebar — solo desktop */}
        <div className="group/rail sticky top-0 z-20 hidden h-screen flex-none md:block">
          {/* Riel — el que ocupa espacio de verdad en el layout. Plegado: solo íconos. */}
          <aside
            className={`flex h-screen flex-none flex-col border-r border-line bg-surface p-4 transition-[width] duration-200 ${
              sidebarCollapsed ? "w-[72px] items-center" : "w-[232px]"
            }`}
          >
            <div className={`mb-4 w-full border-b border-line pb-5 ${sidebarCollapsed ? "px-0" : "px-2"}`}>
              <div className={`mb-2.5 flex items-center ${sidebarCollapsed ? "flex-col gap-2" : "justify-between"}`}>
                <WordmarkIcon size="md" />
                {!sidebarCollapsed && (
                  <div className="flex items-center gap-1">
                    <ThemeToggle />
                    <NotificationBell
                      userId={userId}
                      notifs={notifs}
                      onMarkRead={markRead}
                      onMarkAllRead={markAllRead}
                      align="left"
                    />
                  </div>
                )}
              </div>
              {!sidebarCollapsed && <WordmarkText size="md" />}
            </div>

            {!sidebarCollapsed && <OnlineStrip excludeId={userId} />}

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-global-search"))}
                className="mb-3 flex items-center justify-between rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-[13px] text-ink-faint transition-colors hover:text-ink"
              >
                <span className="flex items-center gap-1.5">
                  <Search size={14} strokeWidth={2} />
                  Buscar…
                </span>
                <span className="rounded border border-line bg-surface px-1.5 py-0.5 text-[11px] font-semibold">
                  ⌘K
                </span>
              </button>
            )}

            <NavLinks pathname={activePath} isAdmin={isAdmin} onNavigate={setPending} iconOnly={sidebarCollapsed} />

            <div className={`mt-auto w-full border-t border-line pt-3.5 ${sidebarCollapsed ? "flex justify-center" : ""}`}>
              {sidebarCollapsed ? (
                <AvatarUpload userId={userId} nombre={nombre} url={avatar} size={30} onUploaded={setAvatar} />
              ) : (
                userBlock
              )}
            </div>

            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Expandir menú" : "Plegar menú"}
              className={`icon-btn absolute -right-3 top-[70px] flex-none border border-line bg-surface shadow-[var(--shadow)] ${
                sidebarCollapsed ? "opacity-0 transition-opacity group-hover/rail:opacity-100" : ""
              }`}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={14} strokeWidth={2} /> : <PanelLeftClose size={14} strokeWidth={2} />}
            </button>
          </aside>

          {/* Panel flotante — aparece al pasar el mouse sobre el riel plegado, sin correr el contenido. */}
          {sidebarCollapsed && (
            <aside
              className="invisible absolute left-0 top-0 z-30 flex h-screen w-[232px] -translate-x-1 flex-col border-r border-line bg-surface p-4 opacity-0 shadow-[var(--shadow-lift)] transition-all duration-150 group-hover/rail:visible group-hover/rail:translate-x-0 group-hover/rail:opacity-100"
            >
              <div className="mb-4 border-b border-line pb-5 px-2">
                <div className="mb-2.5 flex items-center justify-between">
                  <WordmarkIcon size="md" />
                  <div className="flex items-center gap-1">
                    <ThemeToggle />
                    <NotificationBell
                      userId={userId}
                      notifs={notifs}
                      onMarkRead={markRead}
                      onMarkAllRead={markAllRead}
                      align="left"
                    />
                  </div>
                </div>
                <WordmarkText size="md" />
              </div>

              <OnlineStrip excludeId={userId} />

              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("open-global-search"))}
                className="mb-3 flex items-center justify-between rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-[13px] text-ink-faint transition-colors hover:text-ink"
              >
                <span className="flex items-center gap-1.5">
                  <Search size={14} strokeWidth={2} />
                  Buscar…
                </span>
                <span className="rounded border border-line bg-surface px-1.5 py-0.5 text-[11px] font-semibold">
                  ⌘K
                </span>
              </button>

              <NavLinks pathname={activePath} isAdmin={isAdmin} onNavigate={setPending} />

              <div className="mt-auto border-t border-line pt-3.5">{userBlock}</div>
            </aside>
          )}
        </div>

        <main className="min-w-0 flex-1 overflow-x-clip px-4 pb-28 pt-6 md:px-10 md:py-8">{children}</main>
      </div>

      <GlobalSearch />
      <OfflineBanner />
      <CelebrationToast />
      <StreakCountdownBanner />
      <NavProgress />
      <PageSweep />
      <CardGlowTracker />
      <PullToRefresh />
      <NivelUpWatcher userId={userId} />
      <HitosWatcher userId={userId} nombre={nombre} />
      <LogroGrande userId={userId} />
      <CambioMesWatcher userId={userId} />
      <FaviconNivel />
      <TutorialPopup userId={userId} />
      <BottomNav pathname={activePath} menuOpen={menuOpen} onMore={() => setMenuOpen((v) => !v)} onNavigate={setPending} />
      <SubmitFeedback />
      <QuickAddFab />
      <BrandSplash />
      <RippleEffect />
      <LiveNotificationToast
        userId={userId}
        onNew={(n) => setNotifs((prev) => (prev.some((p) => p.id === n.id) ? prev : [n, ...prev]))}
      />
    </div>
    </NivelesProvider>
    </OnlinePresenceProvider>
    </ToastProvider>
  );
}

function OnlineStrip({ excludeId }: { excludeId: string }) {
  const online = useOnlinePresence();
  const others = online.filter((u) => u.id !== excludeId);
  if (others.length === 0) return null;
  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2">
      <span className="relative flex h-2 w-2 flex-none">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
      </span>
      <div className="flex -space-x-1.5">
        {others.slice(0, 5).map((u) => (
          <span key={u.id} title={u.nombre} className="ring-2 ring-surface-2 rounded-full">
            <Avatar nombre={u.nombre} url={u.avatar_url} size={20} userId={u.id} />
          </span>
        ))}
      </div>
      <span className="text-[12px] text-ink-soft">
        {others.length === 1 ? `${others[0].nombre} en línea` : `${others.length} en línea`}
      </span>
    </div>
  );
}
