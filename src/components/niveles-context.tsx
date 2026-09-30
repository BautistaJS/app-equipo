"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { nivelForPuntos, type Nivel } from "@/lib/niveles";
import type { TeamPuntosRow } from "@/lib/database.types";

const PuntosCtx = createContext<Record<string, number>>({});
const DesgloseCtx = createContext<Record<string, TeamPuntosRow>>({});
/** ProfileLink publica acá el id de la persona, así cualquier Avatar adentro sabe de quién es. */
export const NivelIdCtx = createContext<string | null>(null);
const MiIdCtx = createContext<string | null>(null);

/** Carga los puntos de todo el equipo una vez, para pintar el nivel de cada persona donde aparezca. */
export function NivelesProvider({ children, meId = null }: { children: React.ReactNode; meId?: string | null }) {
  const [map, setMap] = useState<Record<string, number>>({});
  const [desglose, setDesglose] = useState<Record<string, TeamPuntosRow>>({});

  useEffect(() => {
    const supabase = createClient();
    supabase.rpc("team_puntos").then(({ data }) => {
      setMap(Object.fromEntries((data ?? []).map((r) => [r.member_id, r.puntos])));
      setDesglose(Object.fromEntries((data ?? []).map((r) => [r.member_id, r])));
    });
  }, []);

  return (
    <MiIdCtx.Provider value={meId}>
      <PuntosCtx.Provider value={map}>
        <DesgloseCtx.Provider value={desglose}>{children}</DesgloseCtx.Provider>
      </PuntosCtx.Provider>
    </MiIdCtx.Provider>
  );
}

export function useNivelDe(id?: string | null): Nivel | null {
  const map = useContext(PuntosCtx);
  const ctxId = useContext(NivelIdCtx);
  const uid = id ?? ctxId;
  if (!uid || map[uid] == null) return null;
  return nivelForPuntos(map[uid]).actual;
}

/** Puntos crudos de una persona (o null si todavía no se cargaron) — para calcular
 * el % de avance hacia el próximo nivel, más allá de solo el nivel actual. */
export function usePuntosDe(id?: string | null): number | null {
  const map = useContext(PuntosCtx);
  const ctxId = useContext(NivelIdCtx);
  const uid = id ?? ctxId;
  if (!uid || map[uid] == null) return null;
  return map[uid];
}

/** Desglose completo (calificados, días activos, combos, invitados, insignias,
 * multiplicador) de una persona — de dónde salen sus puntos, no solo el total. */
export function useDesgloseDe(id?: string | null): TeamPuntosRow | null {
  const map = useContext(DesgloseCtx);
  const ctxId = useContext(NivelIdCtx);
  const uid = id ?? ctxId;
  if (!uid || !map[uid]) return null;
  return map[uid];
}

/** Nivel de quien está usando la app (para cosas que dependen de "mi" nivel, como la altura de la cordillera). */
export function useMiNivel(): Nivel | null {
  const map = useContext(PuntosCtx);
  const meId = useContext(MiIdCtx);
  if (!meId || map[meId] == null) return null;
  return nivelForPuntos(map[meId]).actual;
}

/** Id de quien está usando la app — para comparar "mi" fila contra las demás (ej. cambio de puesto en el ranking). */
export function useMiId(): string | null {
  return useContext(MiIdCtx);
}
