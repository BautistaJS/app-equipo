// Lee el "statement" (resumen de cuenta) de Exness y encuentra los errores de manejo. Sin base de datos ni red.

export type Operacion = {
  tipo: "buy" | "sell";
  abre: number;
  cierra: number;
  simbolo: string;
  lotes: number;
  sl: number;
  resultado: number;
  /** Cómo se cerró según el CSV ("sl", "tp", "user", "so" = cierre forzado). El PDF no lo trae. */
  motivo?: string;
};
/** `interno`: pasó plata entre sus propias cuentas de Exness; no entró ni salió de su bolsillo. */
export type Movimiento = { fecha: number; monto: number; interno: boolean };
/** `inicial`: lo que ya había en la cuenta cuando empieza el período del resumen. */
export type Estado = { sinPlata?: boolean; cuenta: string | null; inicial: number; operaciones: Operacion[]; movimientos: Movimiento[] };

const FECHA = String.raw`(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})`;
const NUM = String.raw`(-?[\d.]+)`;
// id tipo apertura símbolo precio lotes cierre precio lotes S/L T/P comisión impuestos swap resultado
const OPERACION = new RegExp(
  `^\\d+ (buy|sell) ${FECHA} (\\S+) ${NUM} ${NUM} ${FECHA} ${NUM} ${NUM} ${NUM} ${NUM} ${NUM} ${NUM} ${NUM} (-?\\d{1,3}(?: \\d{3})*(?:\\.\\d+)?)$`,
);
const BALANCE = new RegExp(`^\\d+ balance ${FECHA} (.*?)\\s(-?\\d{1,3}(?: \\d{3})*(?:\\.\\d+)?)$`);

const aFecha = (s: string) => Date.parse(s.replace(" ", "T") + "Z");
const aNumero = (s: string) => Number(s.replace(/ /g, ""));

/** Recibe el PDF ya pasado a renglones de texto. */
export function leerEstado(renglones: string[]): Estado {
  const operaciones: Operacion[] = [];
  const movimientos: Movimiento[] = [];
  let cuenta: string | null = null;
  let saldoFinal: number | null = null;
  let compensacion = 0;
  for (const crudo of renglones) {
    const r = crudo.replace(/\s+/g, " ").trim();
    cuenta ??= r.match(/Account: ?(\d+)/)?.[1] ?? null;
    const s = saldoFinal === null && r.match(/Balance: ?(-?\d{1,3}(?: \d{3})*(?:\.\d+)?)/);
    if (s) saldoFinal = aNumero(s[1]);
    const op = r.match(OPERACION);
    if (op) {
      const [, tipo, abre, simbolo, , lotes, cierra, , , sl, , comision, impuestos, swap, ganancia] = op;
      operaciones.push({
        tipo: tipo as "buy" | "sell",
        abre: aFecha(abre),
        cierra: aFecha(cierra),
        simbolo,
        lotes: Number(lotes),
        sl: Number(sl),
        resultado: aNumero(ganancia) + Number(comision) + Number(impuestos) + Number(swap),
      });
      continue;
    }
    const b = r.match(BALANCE);
    // "D-NULL" es la compensación de Exness por saldo negativo, no plata que puso el cliente.
    if (b && /NULL/i.test(b[2])) compensacion += aNumero(b[3]);
    else if (b) movimientos.push({ fecha: aFecha(b[1]), monto: aNumero(b[3]), interno: /ALLINT|-INT-/i.test(b[2]) });
  }
  // Saldo final menos todo lo que pasó en el período = con cuánto arrancó.
  const antes = saldoFinal === null ? 0 : saldoFinal - compensacion - suma(movimientos.map((m) => m.monto)) - suma(operaciones.map((o) => o.resultado));
  return { cuenta, inicial: antes >= 1 ? Math.round(antes * 100) / 100 : 0, operaciones: operaciones.sort((a, b) => a.abre - b.abre), movimientos };
}

const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
/** El CSV de "Historial de operaciones" de Exness: trae las operaciones, pero no depósitos, saldo ni número de cuenta. */
export function leerHistorialCsv(texto: string): Estado {
  const [cabecera = "", ...filas] = texto.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const columnas = cabecera.split(",").map((c) => c.trim().toLowerCase());
  const operaciones: Operacion[] = [];
  if (["opening_time_utc", "closing_time_utc", "type", "profit", "symbol"].every((c) => columnas.includes(c))) {
    for (const fila of filas) {
      const celdas = fila.split(",");
      const v = (c: string) => celdas[columnas.indexOf(c)]?.trim() ?? "";
      const tipo = v("type");
      if ((tipo !== "buy" && tipo !== "sell") || !v("closing_time_utc")) continue;
      operaciones.push({
        tipo,
        abre: Date.parse(v("opening_time_utc").slice(0, 19) + "Z"),
        cierra: Date.parse(v("closing_time_utc").slice(0, 19) + "Z"),
        simbolo: v("symbol"),
        lotes: Number(v("lots")),
        sl: Number(v("stop_loss")),
        resultado: Number(v("profit")) + Number(v("commission")) + Number(v("swap")),
        motivo: v("close_reason").toLowerCase(),
      });
    }
  }
  return { sinPlata: true, cuenta: null, inicial: 0, movimientos: [], operaciones: operaciones.sort((a, b) => a.abre - b.abre) };
}

/** Hasta US$0,50 para arriba o para abajo es salir en cero (break even): ni ganada ni perdida. */
export const BREAK_EVEN = 0.5;

const suma = (a: number[]) => a.reduce((t, n) => t + n, 0);
const mediana = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
const usd = (n: number) => "US$" + Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 });
const dia = (t: number) => `${new Date(t).getUTCDate()}/${new Date(t).getUTCMonth() + 1}`;
export const nombreSimbolo = (s: string) =>
  /^XAU/i.test(s) ? "oro" : /^XAG/i.test(s) ? "plata" : /^BTC/i.test(s) ? "bitcoin" : /^ETH/i.test(s) ? "ethereum" : /OIL/i.test(s) ? "petróleo" : s.replace(/m$/, "");

export type Clave = "forzado" | "peores" | "sin_stop" | "rescate" | "tamano" | "doble" | "pierde_mas" | "apurado";
export type Hallazgo = { clave: Clave; titulo: string; detalle: string; mensaje: string; peso: number };

export function analizar({ operaciones: ops, movimientos, inicial, sinPlata }: Estado) {
  const afuera = movimientos.filter((m) => !m.interno);
  const depositado = suma(afuera.filter((m) => m.monto > 0).map((m) => m.monto));
  const retirado = -suma(afuera.filter((m) => m.monto < 0).map((m) => m.monto));
  const neto = suma(ops.map((o) => o.resultado));
  const ganadas = ops.filter((o) => o.resultado > BREAK_EVEN);
  const perdidas = ops.filter((o) => o.resultado < -BREAK_EVEN);
  const enCero = ops.length - ganadas.length - perdidas.length;
  const perdidaBruta = -suma(perdidas.map((o) => o.resultado));
  /** Saldo cerrado justo antes de abrir: depósitos y retiros hasta ahí más lo ya cerrado. */
  const saldoAl = (t: number) => inicial + suma(movimientos.filter((m) => m.fecha <= t).map((m) => m.monto)) + suma(ops.filter((o) => o.cierra < t).map((o) => o.resultado));

  const hallazgos: Hallazgo[] = [];

  const peores = [...perdidas].sort((a, b) => a.resultado - b.resultado).slice(0, 2);
  const enPeores = -suma(peores.map((o) => o.resultado));
  // El porcentaje va sobre lo que perdió de verdad (neto); si esas dos superan el neto, sobre la suma de pérdidas.
  const base = neto < 0 && enPeores <= -neto ? -neto : perdidaBruta;
  if (peores.length === 2 && perdidas.length > 4 && enPeores / base >= 0.25) {
    const cuales = peores.map((o) => `${nombreSimbolo(o.simbolo)} del ${dia(o.abre)} (${usd(o.resultado)}${o.sl ? "" : ", sin stop"})`).join(" y ");
    const pct = Math.round((enPeores / base) * 100);
    hallazgos.push({
      clave: "peores",
      titulo: "Dos operaciones se llevaron buena parte de la pérdida",
      detalle: `${cuales}: ${usd(enPeores)}, el ${pct}% de todo lo perdido.`,
      mensaje: `Lo más grave fueron dos operaciones: ${cuales}. Entre las dos se fueron ${usd(enPeores)}, el ${pct}% de todo lo que perdiste.`,
      peso: 100,
    });
  }

  const sinStop = perdidas.filter((o) => !o.sl);
  if (sinStop.length) {
    const total = -suma(sinStop.map((o) => o.resultado));
    hallazgos.push({
      clave: "sin_stop",
      titulo: "Pérdidas sin stop loss",
      detalle: `${cuantas(sinStop.length, "operación perdedora terminó", "operaciones perdedoras terminaron")} sin stop: ${usd(total)}.`,
      mensaje: `${sinStop.length === 1 ? "Una operación perdedora no tenía" : `${sinStop.length} operaciones perdedoras no tenían`} stop, y ahí se fueron ${usd(total)}.`,
      peso: 90 * Math.min(1, total / (perdidaBruta || 1) + 0.3),
    });
  }

  // Depósitos hechos mientras había una operación abierta que terminó perdiendo. Montos chicos (menos del 10% del saldo) no cuentan.
  const rescates = afuera.filter((m) => m.monto > 0 && m.monto >= 0.1 * saldoAl(m.fecha - 1) && perdidas.some((o) => o.abre < m.fecha && o.cierra > m.fecha));
  if (rescates.length) {
    const total = suma(rescates.map((m) => m.monto));
    hallazgos.push({
      clave: "rescate",
      titulo: "Cargó plata con una operación perdedora abierta",
      detalle: `${rescates.length} depósito${rescates.length === 1 ? "" : "s"} (${usd(total)}) mientras había operaciones abiertas que terminaron en pérdida.`,
      mensaje: `Cargaste ${usd(total)} mientras tenías operaciones abiertas que venían perdiendo. No sirve poner plata para aguantar una operación.`,
      peso: 80,
    });
  }

  // Sin saber cuánta plata había (CSV) no se puede medir el riesgo por operación.
  const grandes = (sinPlata ? [] : perdidas)
    .map((o) => {
      const saldo = saldoAl(o.abre);
      return { o, saldo, parte: saldo > 0 ? -o.resultado / saldo : 0 };
    })
    .filter((x) => x.parte >= 0.1)
    .sort((a, b) => b.parte - a.parte);
  if (grandes.length) {
    const g = grandes[0];
    const pct = Math.min(100, Math.round(g.parte * 100));
    hallazgos.push({
      clave: "tamano",
      titulo: "Arriesgó demasiado en una sola operación",
      detalle: `${cuantas(grandes.length, "operación perdió", "operaciones perdieron")} el 10% del saldo o más. La peor: el ${dia(g.o.abre)} en ${nombreSimbolo(g.o.simbolo)}, ${usd(g.o.resultado)} con ${usd(g.saldo)} en la cuenta (${pct}%).`,
      mensaje: `Arriesgaste demasiado para lo que tenías: el ${dia(g.o.abre)} había ${usd(g.saldo)} y perdiste ${usd(g.o.resultado)} en una sola de ${nombreSimbolo(g.o.simbolo)}.`,
      peso: 70,
    });
  }

  // Dos entradas iguales (mismo activo y dirección) abiertas a la vez, con menos de 30 minutos de diferencia.
  const dobles = perdidas.filter((b) => perdidas.some((a) => a !== b && a.simbolo === b.simbolo && a.tipo === b.tipo && a.abre < b.abre && b.abre - a.abre < 1_800_000 && a.cierra > b.abre));
  if (dobles.length) {
    hallazgos.push({
      clave: "doble",
      titulo: "Repitió la misma operación",
      detalle: `${cuantas(dobles.length, "vez", "veces")} abrió otra igual (mismo activo y dirección) con la anterior todavía abierta, y perdió.`,
      mensaje: `${cuantas(dobles.length, "vez", "veces")} abriste otra operación igual con la anterior todavía abierta, y perdiste. Así, cuando sale mal, duele el doble.`,
      peso: 55,
    });
  }

  const forzados = perdidas.filter((o) => o.motivo === "so");
  if (forzados.length) {
    const total = -suma(forzados.map((o) => o.resultado));
    hallazgos.push({
      clave: "forzado",
      titulo: "Exness le cerró operaciones por falta de margen",
      detalle: `${cuantas(forzados.length, "operación cerrada", "operaciones cerradas")} a la fuerza (stop out): ${usd(total)}.`,
      mensaje: `Exness te cerró ${cuantas(forzados.length, "operación", "operaciones")} porque la cuenta ya no aguantaba: ${usd(total)}. Eso es estar operando mucho más grande de lo que la cuenta permite.`,
      peso: 95,
    });
  }

  const gana = mediana(ganadas.map((o) => o.resultado));
  const pierde = -mediana(perdidas.map((o) => o.resultado));
  if (ganadas.length && perdidas.length && pierde > gana) {
    hallazgos.push({
      clave: "pierde_mas",
      titulo: "Cuando pierde, pierde más de lo que gana",
      detalle: `Ganó ${ganadas.length}, perdió ${perdidas.length} y ${enCero} salieron en cero. Ganancia típica ${usd(gana)}, pérdida típica ${usd(pierde)}.`,
      mensaje: `Cuando ganabas, ganabas poco (${usd(gana)} aprox) y cuando perdías, perdías más (${usd(pierde)}).`,
      peso: 50,
    });
  }

  const porCierre = [...ops].sort((a, b) => a.cierra - b.cierra);
  const calientes = ops.filter((o) => {
    let previa: Operacion | undefined;
    for (const p of porCierre) if (p.cierra <= o.abre) previa = p;
    return !!previa && previa.resultado < -BREAK_EVEN && o.abre - previa.cierra < 180_000;
  }).length;
  const relampago = ops.filter((o) => o.cierra - o.abre < 120_000).length;
  if (calientes >= 5 || (relampago >= 3 && relampago >= ops.length * 0.15)) {
    hallazgos.push({
      clave: "apurado",
      titulo: "Opera apurado",
      detalle: `${cuantas(relampago, "operación duró", "operaciones duraron")} menos de 2 minutos y ${cuantas(calientes, "vez", "veces")} volvió a entrar antes de 3 minutos después de perder.`,
      mensaje: `Estás operando muy apurado: ${cuantas(relampago, "operación duró", "operaciones duraron")} menos de 2 minutos y ${cuantas(calientes, "vez", "veces")} volviste a entrar antes de 3 minutos después de perder. Ahí se opera caliente.`,
      peso: 40,
    });
  }

  const conStop = ops.filter((o) => o.sl).length;
  const bienSimbolos = Array.from(new Set(ops.map((o) => o.simbolo))).filter((s) => {
    const del = ops.filter((o) => o.simbolo === s);
    return del.length >= 10 && suma(del.map((o) => o.resultado)) > 0;
  });
  const bien: string[] = [];
  if (neto > 0) bien.push(`terminaste ${usd(neto)} arriba`);
  if (ops.length && conStop / ops.length >= (sinStop.length ? 0.9 : 0.5)) bien.push("en la mayoría de las operaciones pusiste stop, o sea que sabés hacerlo");
  if (bienSimbolos.length) bien.push(`en ${bienSimbolos.map(nombreSimbolo).join(" y ")} te fue mejor`);

  const porSimbolo: Record<string, { ops: number; neto: number }> = {};
  for (const o of ops) {
    const k = nombreSimbolo(o.simbolo);
    porSimbolo[k] ??= { ops: 0, neto: 0 };
    porSimbolo[k].ops++;
    porSimbolo[k].neto += o.resultado;
  }

  return {
    inicial,
    desde: ops[0]?.abre ?? null,
    sinPlata: !!sinPlata,
    porSimbolo,
    conStop,
    depositado,
    retirado,
    neto,
    total: ops.length,
    ganadas: ganadas.length,
    perdidas: perdidas.length,
    enCero,
    saldo: sinPlata ? null : Math.max(0, inicial + suma(movimientos.map((m) => m.monto)) + neto),
    pierdeTipica: pierde,
    ganaTipica: gana,
    hallazgos: hallazgos.sort((a, b) => b.peso - a.peso),
    bien,
  };
}

export type Analisis = ReturnType<typeof analizar>;

/** Una regla por error, con los números de esa cuenta. */
export function reglasPara(claves: Clave[], datos: { saldo?: number | null; pierdeTipica?: number; enCero?: number; total?: number } = {}) {
  const { saldo, pierdeTipica, enCero = 0, total = 0 } = datos;
  const tope =
    saldo == null
      ? "arriesgá como máximo el 2% de tu cuenta en cada operación"
      : saldo < 1
        ? "la cuenta quedó en cero: antes de volver a cargar, practicá en demo"
        : saldo < 50
        ? `con ${usd(saldo)} en la cuenta casi cualquier operación es demasiado grande: seguí en demo por ahora`
        : `antes de entrar fijate cuánto perdés si toca el stop: no más de ${usd(saldo * 0.02)}`;
  const casiSiempreEnCero = total > 0 && enCero / total >= 0.25;
  const regla: Record<Clave, string> = {
    forzado: "bajá el lote a 0,01 y tené una sola operación abierta hasta que dejes de sufrir cierres forzados",
    peores: "poné el stop antes de entrar y aceptá esa pérdida: una sola operación no puede borrar semanas",
    sin_stop: "ninguna operación sin stop, se pone en el momento de entrar y no se corre en contra",
    rescate: "si una operación va mal, se cierra. No se carga plata para aguantarla",
    tamano: tope,
    doble: "una sola operación abierta por activo: nada de sumar otra igual",
    pierde_mas: casiSiempreEnCero
      ? "no corras el stop a la entrada apenas se mueve a favor: dejá que llegue al objetivo, y que el objetivo sea el doble del stop"
      : `que el objetivo sea el doble del stop${pierdeTipica ? `: si arriesgás ${usd(pierdeTipica)}, buscá ${usd(pierdeTipica * 2)}` : ""}`,
    apurado: "después de una pérdida, 15 minutos sin tocar nada. Máximo 5 operaciones por día",
  };
  // Las dos hablan del stop: alcanza con una.
  return claves.filter((c) => c !== "peores" || !claves.includes("sin_stop")).map((c) => regla[c]);
}

const CIERRE: Record<Clave, string> = {
  forzado: "Antes de volver a operar en real, hagamos una semana en demo con 0,01. Te va?",
  peores: "La próxima antes de entrar pasame dónde va el stop y lo vemos. Dale?",
  sin_stop: "Probá una semana sin una sola operación sin stop y mandame el resumen. Te va?",
  rescate: "Antes de cargar de nuevo, escribime y lo vemos juntos. Dale?",
  tamano: "Si querés calculamos juntos qué lote te corresponde. Te va?",
  doble: "Probá una semana con una sola operación a la vez y contame cómo te sentís. Dale?",
  pierde_mas: "Elegimos juntos un par de entradas y vemos dónde poner el objetivo, te va?",
  apurado: "Probá una semana operando menos y mandame el resumen para compararlo. Dale?",
};

function armar(nombre: string | null, intro: string, cuerpo: string[], claves: Clave[], datos: Parameters<typeof reglasPara>[1], neto: number) {
  const partes = [`Hola${nombre ? ` ${nombre.trim().split(/\s+/)[0]}` : ""}! ${intro}`, ...cuerpo];
  if (claves.length) {
    partes.push(`Para esta semana:\n${reglasPara(claves, datos).map((r) => `• ${r}`).join("\n")}`);
    partes.push(CIERRE[claves[0]]);
  } else partes.push(neto < 0 ? "Lo vemos juntos esta semana?" : "Vas bien. Seguí igual y lo repasamos en un tiempo.");
  return partes.join("\n\n");
}

/** Cuántas gana y cuántas pierde, y qué significa: va en todas las devoluciones. */
export function fraseAciertos(a: { ganadas: number; perdidas: number; enCero?: number; neto: number; ganaTipica?: number; pierdeTipica?: number }) {
  const cuenta = `ganaste ${a.ganadas}, perdiste ${a.perdidas}${a.enCero ? ` y ${a.enCero} salieron en cero` : ""}`;
  const montos = a.ganaTipica && a.pierdeTipica ? ` La ganancia típica es ${usd(a.ganaTipica)} y la pérdida típica ${usd(a.pierdeTipica)}.` : "";
  if (a.neto > 0) return `Sos rentable en este período: ${cuenta}.${montos}`;
  if (a.ganadas > a.perdidas) {
    return `Algo bueno que quiero que sepas: ganás más veces de las que perdés (${cuenta}), o sea que acertar sabés.${montos} Por eso igual quedás abajo: lo que hay que achicar son las pérdidas.`;
  }
  return `En cantidad, ${cuenta}.${montos}`;
}

export type Deposito = { monto: number; fuente: "resumen" | "anotado" | "revolution" | "manual" } | null;

/** "$300", "1.000" o "300,50" → número. */
function leerMonto(texto: string | null | undefined) {
  let t = (texto ?? "").replace(/[^\d.,]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** El depósito para el reporte: el del resumen; si no figura, el anotado en el cliente; si no, Revolution; si no, el puesto a mano. */
export function depositoDe(datos: { depositado: number; depositoManual?: number }, anotado: { fondeo?: string | null; revolution?: number | null } = {}): Deposito {
  if (datos.depositado > 0) return { monto: datos.depositado, fuente: "resumen" };
  const fondeo = leerMonto(anotado.fondeo);
  if (fondeo) return { monto: fondeo, fuente: "anotado" };
  if (anotado.revolution && anotado.revolution > 0) return { monto: anotado.revolution, fuente: "revolution" };
  return datos.depositoManual ? { monto: datos.depositoManual, fuente: "manual" } : null;
}

function fraseDeposito(dep: Deposito, inicial = 0) {
  if (!dep) return "En este resumen no figura cuánto depositaste.";
  if (dep.fuente === "resumen") return `Depositaste ${usd(dep.monto)}${inicial > 0 ? `, y ya tenías ${usd(inicial)} en la cuenta cuando empieza el resumen` : ""}.`;
  return `Depositaste ${usd(dep.monto)}${dep.fuente === "manual" ? "" : " según mis registros"} (en este resumen no figura).`;
}

export function mensajeRevision(a: Analisis, nombre: string | null, dep: Deposito = depositoDe(a)) {
  // Van todos los errores. "Pierde más de lo que gana" ya lo cuenta la frase de aciertos; su regla sí va.
  const principales = a.hallazgos;
  const intro = `${fraseDeposito(dep, a.inicial)} Miré tus ${a.total} operaciones: ${a.neto < 0 ? `quedaste ${usd(a.neto)} abajo` : `vas ${usd(a.neto)} arriba`}.`;
  const cuerpo = [fraseAciertos(a), ...a.hallazgos.filter((h) => h.clave !== "pierde_mas").map((h) => h.mensaje)];
  // Si un solo activo explica la mayor parte de lo perdido, se lo dice.
  const [activo, datosActivo] = Object.entries(a.porSimbolo).sort((x, y) => x[1].neto - y[1].neto)[0] ?? [];
  if (activo && a.neto < 0 && datosActivo.neto <= a.neto * 0.6 && Object.keys(a.porSimbolo).length > 1) {
    cuerpo.push(`Donde más se te va es en ${activo}: ${usd(datosActivo.neto)} en ${datosActivo.ops} operaciones.`);
  }
  if (a.bien.length) cuerpo.push(`Lo bueno: ${a.bien.join("; ")}.`);
  return armar(nombre, intro, cuerpo, principales.map((h) => h.clave), a, a.neto);
}

// ---------- Comparación entre cuentas revisadas ----------

/** Lo que se guarda de cada revisión (el PDF y las operaciones no se guardan). */
export type Resumen = {
  total: number;
  ganadas: number;
  perdidas: number;
  /** Falta en las revisiones guardadas antes de separar el break even. */
  enCero?: number;
  conStop: number;
  depositado: number;
  retirado: number;
  neto: number;
  errores: Clave[];
  porSimbolo: Record<string, { ops: number; neto: number }>;
};

export const resumir = (a: Analisis): Resumen => ({
  total: a.total,
  ganadas: a.ganadas,
  perdidas: a.perdidas,
  enCero: a.enCero,
  conStop: a.conStop,
  depositado: a.depositado,
  retirado: a.retirado,
  neto: a.neto,
  errores: a.hallazgos.map((h) => h.clave),
  porSimbolo: a.porSimbolo,
});

export const NOMBRE_ERROR: Record<Clave, string> = {
  forzado: "Cierres forzados por falta de margen",
  peores: "Dos operaciones explican gran parte de la pérdida",
  sin_stop: "Pérdidas sin stop loss",
  rescate: "Cargan plata para aguantar una pérdida",
  tamano: "Arriesgan demasiado por operación",
  doble: "Repiten la misma operación",
  pierde_mas: "Pierden más de lo que ganan por operación",
  apurado: "Operan apurados",
};

export function comparar(lista: Resumen[]) {
  const total = (f: (r: Resumen) => number) => suma(lista.map(f));
  const errores = (Object.keys(NOMBRE_ERROR) as Clave[])
    .map((clave) => ({ clave, cuentas: lista.filter((r) => r.errores.includes(clave)).length }))
    .filter((e) => e.cuentas > 0)
    .sort((a, b) => b.cuentas - a.cuentas);
  const simbolos = new Map<string, { ops: number; neto: number }>();
  for (const r of lista) {
    for (const [s, v] of Object.entries(r.porSimbolo)) {
      const x = simbolos.get(s) ?? { ops: 0, neto: 0 };
      simbolos.set(s, { ops: x.ops + v.ops, neto: x.neto + v.neto });
    }
  }
  const ops = total((r) => r.total);
  return {
    cuentas: lista.length,
    enGanancia: lista.filter((r) => r.neto > 0).length,
    neto: total((r) => r.neto),
    depositado: total((r) => (r as Guardado).depositoUsado ?? r.depositado),
    operaciones: ops,
    pctGanadas: ops ? Math.round((total((r) => r.ganadas) / ops) * 100) : 0,
    pctEnCero: ops ? Math.round((total((r) => r.enCero ?? 0) / ops) * 100) : 0,
    pctConStop: ops ? Math.round((total((r) => r.conStop) / ops) * 100) : 0,
    errores,
    simbolos: Array.from(simbolos, ([nombre, v]) => ({ nombre, ...v })).sort((a, b) => b.ops - a.ops),
  };
}

/** Frase para el cliente por cada error, para las revisiones guardadas sin el detalle. */
const FRASE_ERROR: Record<Clave, string> = {
  forzado: "Exness te cerró operaciones porque la cuenta ya no aguantaba: estabas operando demasiado grande.",
  peores: "Dos operaciones se llevaron buena parte de lo que perdiste.",
  sin_stop: "Tuviste operaciones perdedoras sin stop.",
  rescate: "Cargaste plata para aguantar operaciones que venían perdiendo.",
  tamano: "Arriesgaste demasiado en una sola operación.",
  doble: "Abriste dos veces la misma operación, así que cuando salió mal dolió el doble.",
  pierde_mas: "Cuando ganabas, ganabas poco, y cuando perdías, perdías más.",
  apurado: "Varias veces volviste a entrar enseguida después de perder. Ahí se opera caliente.",
};

/** Lo que hay en la columna `datos` de cada revisión. */
export type Guardado = Resumen & { informe?: Analisis; mensajeEditado?: string; depositoManual?: number; depositoUsado?: number | null };

/** El mensaje de una revisión guardada: el que editaste, o el armado a partir de sus errores. */
export function mensajeGuardado(datos: Guardado, nombre: string | null, dep: Deposito) {
  if (datos.mensajeEditado) return datos.mensajeEditado;
  if (datos.informe) return mensajeRevision(datos.informe, nombre, dep);
  return armar(nombre, `${fraseDeposito(dep)} Estuve mirando tu resumen y te paso lo que vi.`, [fraseAciertos(datos), ...datos.errores.filter((e) => e !== "pierde_mas").map((e) => FRASE_ERROR[e])], datos.errores, datos, datos.neto);
}

