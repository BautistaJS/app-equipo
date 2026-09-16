const FRASES = [
  "La constancia de hoy es la comisión del mes que viene.",
  "Un cliente por día es un equipo imparable en un año.",
  "No se trata de la suerte del mercado, se trata de la disciplina del equipo.",
  "Cada cliente calificado es un ladrillo — seguí construyendo.",
  "El equipo que suma todos los días, gana todos los meses.",
  "Los resultados grandes empiezan con hábitos chicos y repetidos.",
  "Hoy es un buen día para sumar un cliente más a la cartera.",
  "El ahorro de hoy es la libertad de mañana.",
  "No corras detrás del resultado — construí el proceso y el resultado llega.",
  "Tu red crece cuando vos crecés primero.",
  "La mejor comisión es la que se cobra por trabajo constante, no por casualidad.",
  "Un cliente sin calificar de hace 40 días también fue nuevo alguna vez — no lo dejes enfriar.",
  "El que suma en equipo, multiplica solo.",
  "Cada día que no cargás un cliente, alguien más sí lo está haciendo.",
  "La comisión indirecta es el premio a quien enseña, no solo a quien vende.",
  "Disciplina hoy, resultados el mes que viene.",
  "No busques el cliente perfecto — buscá el próximo.",
  "El progreso se ve mes a mes, no día a día. Seguí cargando.",
  "Tu peor mes trabajando le gana a tu mejor mes sin hacer nada.",
  "Cuidá a tu equipo como cuidás a tus clientes — los dos vuelven.",
  "La meta de ahorro no se cumple sola: se cumple $100 por vez.",
  "Hoy sembrás, en unos meses cosechás.",
  "El que forma equipo no depende de un solo mes bueno.",
  "Cada llamada, cada mensaje, cada seguimiento — todo suma a la cartera.",
];

/** Frase estable durante todo el día (mismo índice para todos, cambia a la medianoche). */
export function quoteOfTheDay(): string {
  const start = new Date(new Date().getFullYear(), 0, 0);
  const diff = Date.now() - start.getTime();
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  return FRASES[dayOfYear % FRASES.length];
}
