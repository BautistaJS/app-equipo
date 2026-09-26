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

export type NivelEstilo = { color: string; gradient: string; brillo: boolean };

// Cada textura es una o más capas de background-image (metal cepillado, cruz de
// plata, chispas de oro, facetas de diamante) que se dibujan encima del degradé
// base del nivel — un fondo con más peso material que un color plano.
const TEXTURAS: Record<string, string> = {
  Bronce:
    "repeating-linear-gradient(52deg, rgba(255,255,255,0.16) 0 1px, transparent 1px 5px), repeating-linear-gradient(52deg, rgba(0,0,0,0.12) 0 1px, transparent 1px 9px)",
  Plata:
    "repeating-linear-gradient(45deg, rgba(255,255,255,0.22) 0 1px, transparent 1px 10px), repeating-linear-gradient(-45deg, rgba(0,0,0,0.08) 0 1px, transparent 1px 10px)",
  Oro: "radial-gradient(rgba(255,255,255,0.9) 1px, transparent 1.6px) 0 0/22px 22px, radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1.4px) 11px 11px/22px 22px",
  Diamante:
    "repeating-linear-gradient(60deg, rgba(255,255,255,0.28) 0 1px, transparent 1px 16px), repeating-linear-gradient(-60deg, rgba(255,255,255,0.18) 0 1px, transparent 1px 16px), repeating-linear-gradient(0deg, rgba(255,255,255,0.12) 0 1px, transparent 1px 16px)",
};

const ESTILOS: Record<string, NivelEstilo> = {
  Bronce: {
    color: "#c07a3e",
    gradient: `${TEXTURAS.Bronce}, linear-gradient(135deg,#e8b07a 0%,#c07a3e 50%,#8a5227 100%)`,
    brillo: false,
  },
  Plata: {
    color: "#9ea8b4",
    gradient: `${TEXTURAS.Plata}, linear-gradient(135deg,#eef1f5 0%,#aeb7c2 50%,#7d8896 100%)`,
    brillo: false,
  },
  Oro: {
    color: "#e3a71b",
    gradient: `${TEXTURAS.Oro}, linear-gradient(135deg,#ffe58f 0%,#e3a71b 50%,#b97a0a 100%)`,
    brillo: true,
  },
  Diamante: {
    color: "#4cc3f5",
    gradient: `${TEXTURAS.Diamante}, linear-gradient(135deg,#a8f0ff 0%,#5aa9ff 45%,#b48cff 100%)`,
    brillo: true,
  },
};

/** Material/color de cada nivel (null para Novato, que no lleva distintivo). */
export function nivelEstilo(n: Nivel | null): NivelEstilo | null {
  return n ? (ESTILOS[n.nombre] ?? null) : null;
}

/** Altura de la cordillera de marca según el nivel: cuanto más alto el nivel, más alta la montaña. */
export function altoCordillera(nivel: Nivel | null | undefined): string {
  const alto: Record<string, number> = { Novato: 48, Bronce: 56, Plata: 65, Oro: 76, Diamante: 88 };
  return `${(nivel && alto[nivel.nombre]) || 66}%`;
}
