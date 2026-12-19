/** Deja un teléfono cargado a mano en el formato que pide wa.me (con código de país).
 * Sin "+" y con 10 dígitos se asume celular argentino. */
export function numeroWhatsApp(telefono: string | null | undefined): string | null {
  const crudo = (telefono ?? "").trim();
  let n = crudo.replace(/\D/g, "");
  const internacional = crudo.startsWith("+") || n.startsWith("00");
  if (n.startsWith("00")) n = n.slice(2);
  if (n.length < 8) return null;

  if (internacional && !n.startsWith("54")) return n;
  if (!internacional && !n.startsWith("54")) {
    n = n.replace(/^0/, "");
    // "11 15 1234 5678": el 15 después de la característica no va.
    if (n.length === 12) n = n.replace(/^(11|\d{3}|\d{4})15/, "$1");
    // Más de 10 dígitos que no empiezan con 54: ya trae el código de otro país.
    if (n.length > 10) return n;
    return n.length === 10 ? `549${n}` : null;
  }
  // Argentina: los celulares llevan un 9 después del 54.
  return n.startsWith("549") ? n : `549${n.slice(2).replace(/^0/, "")}`;
}

export function linkWhatsApp(telefono: string | null | undefined, mensaje: string): string | null {
  const n = numeroWhatsApp(telefono);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}` : null;
}
