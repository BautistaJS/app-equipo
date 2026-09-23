"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { todayLocalISO } from "@/lib/utils";

export type OnlineUser = { id: string; nombre: string; avatar_url: string | null };

const OnlineCtx = createContext<OnlineUser[]>([]);

export function useOnlinePresence() {
  return useContext(OnlineCtx);
}

export function OnlinePresenceProvider({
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
  const [online, setOnline] = useState<OnlineUser[]>([]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel("online-users", {
      config: { presence: { key: userId } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<OnlineUser>();
        const users = Object.values(state)
          .map((entries) => entries[0])
          .filter((u) => !!u) as OnlineUser[];
        setOnline(users);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ id: userId, nombre, avatar_url: avatarUrl });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };

  }, [userId, nombre, avatarUrl]);

  useEffect(() => {
    const supabase = createClient();
    function registrarConexionHoy() {
      const hoy = todayLocalISO();
      const clave = `conexion_registrada_${userId}`;
      try {
        if (window.localStorage.getItem(clave) === hoy) return;
        window.localStorage.setItem(clave, hoy);
      } catch {
        // sin localStorage, se reintenta en cada visita — no rompe nada, solo escribe de más
      }
      supabase
        .from("conexiones_diarias")
        .upsert({ owner_id: userId, fecha: hoy }, { onConflict: "owner_id,fecha" })
        .then(() => {});
    }
    function ping() {
      supabase
        .from("profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("id", userId)
        .then(() => {});
      registrarConexionHoy();
    }
    ping();
    const interval = setInterval(ping, 2 * 60 * 1000);
    function onVisible() {
      if (document.visibilityState === "visible") ping();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);

  return <OnlineCtx.Provider value={online}>{children}</OnlineCtx.Provider>;
}
