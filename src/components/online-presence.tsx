"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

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

  return <OnlineCtx.Provider value={online}>{children}</OnlineCtx.Provider>;
}
