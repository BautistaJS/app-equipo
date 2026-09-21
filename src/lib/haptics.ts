/** Vibración corta del dispositivo (Android; iOS no la expone en web). Nunca rompe si no está soportada. */
export function vibrar(tipo: "toque" | "exito" | "logro") {
  try {
    const patron = tipo === "toque" ? 14 : tipo === "exito" ? [18, 40, 22] : [50, 60, 50, 60, 140];
    navigator.vibrate?.(patron);
  } catch {}
}
