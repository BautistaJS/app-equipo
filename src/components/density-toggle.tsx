"use client";

import { useEffect, useState } from "react";

type Densidad = "comoda" | "compacta";

function aplicar(d: Densidad) {
  document.documentElement.setAttribute("data-density", d);
  try {
    localStorage.setItem("density", d);
  } catch {}
}

/** Interruptor Cómoda / Compacta para las tablas (se recuerda entre pantallas y sesiones). */
export default function DensityToggle() {
  const [d, setD] = useState<Densidad>("comoda");

  useEffect(() => {
    setD(document.documentElement.getAttribute("data-density") === "compacta" ? "compacta" : "comoda");
  }, []);

  function elegir(v: Densidad) {
    setD(v);
    aplicar(v);
  }

  return (
    <div role="group" aria-label="Densidad de las listas" className="inline-flex rounded-lg border border-line p-0.5 text-[12px] font-semibold">
      {(["comoda", "compacta"] as Densidad[]).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => elegir(v)}
          aria-pressed={d === v}
          className={`rounded-md px-2.5 py-1 transition-colors ${
            d === v ? "bg-accent-soft text-accent" : "text-ink-soft hover:text-ink"
          }`}
        >
          {v === "comoda" ? "Cómoda" : "Compacta"}
        </button>
      ))}
    </div>
  );
}
