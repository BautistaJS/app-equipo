"use client";

/** Sello de tampón que se estampa sobre la fila en el instante en que un cliente
 * queda calificado — textura de tinta irregular (filtro de rugosidad compartido
 * con .borde-trazo) y un golpe de escala, no solo un cambio de color del badge. */
export default function SelloCalificado() {
  return (
    <span className="sello-calificado" aria-hidden="true">
      <span className="sello-calificado-anillo">
        <span className="sello-calificado-texto">CALIFICADO</span>
      </span>
    </span>
  );
}
