export type Nivel = { nombre: string; icon: string; min: number };

export const NIVELES: Nivel[] = [
  { nombre: "Novato", icon: "🌱", min: 0 },
  { nombre: "Bronce", icon: "🥉", min: 200 },
  { nombre: "Plata", icon: "🥈", min: 500 },
  { nombre: "Oro", icon: "🥇", min: 1000 },
  { nombre: "Diamante", icon: "💎", min: 2000 },
];

export function nivelForPuntos(puntos: number): { actual: Nivel; siguiente: Nivel | null } {
  let actual = NIVELES[0];
  let siguiente: Nivel | null = null;
  for (let i = 0; i < NIVELES.length; i++) {
    if (puntos >= NIVELES[i].min) {
      actual = NIVELES[i];
      siguiente = NIVELES[i + 1] ?? null;
    }
  }
  return { actual, siguiente };
}

export type NivelEquipo = { nombre: string; icon: string; min: number };

export const NIVELES_EQUIPO: NivelEquipo[] = [
  { nombre: "Arrancando", icon: "🌱", min: 0 },
  { nombre: "En marcha", icon: "🚀", min: 3000 },
  { nombre: "Equipo consolidado", icon: "🏗️", min: 8000 },
  { nombre: "Equipo de élite", icon: "⚡", min: 15000 },
  { nombre: "Leyenda", icon: "👑", min: 25000 },
];

export function nivelEquipoForPuntos(puntos: number): { actual: NivelEquipo; siguiente: NivelEquipo | null } {
  let actual = NIVELES_EQUIPO[0];
  let siguiente: NivelEquipo | null = null;
  for (let i = 0; i < NIVELES_EQUIPO.length; i++) {
    if (puntos >= NIVELES_EQUIPO[i].min) {
      actual = NIVELES_EQUIPO[i];
      siguiente = NIVELES_EQUIPO[i + 1] ?? null;
    }
  }
  return { actual, siguiente };
}
