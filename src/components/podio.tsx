import ProfileLink from "@/components/profile-link";
import Avatar from "@/components/avatar";
import NivelEmblem from "@/components/nivel-emblem";
import { nivelForPuntos } from "@/lib/niveles";

type Item = {
  member_id: string;
  nombre: string;
  avatar_url: string | null;
  puntos: number;
  /** Puntos de nivel de toda la vida, para el emblema — si no se pasa, usa `puntos`. */
  nivelPuntos?: number;
  /** Cuánto cambió el puesto desde la última visita (positivo = subió puestos, negativo = bajó) — solo se calcula para "vos". */
  cambio?: number;
};

const MEDALLAS = [
  { alto: 112, color: "#e3a71b", grad: "linear-gradient(180deg,#ffe58f 0%,#e3a71b 60%,#b97a0a 100%)", emoji: "🥇" },
  { alto: 84, color: "#9ea8b4", grad: "linear-gradient(180deg,#eef1f5 0%,#aeb7c2 60%,#7d8896 100%)", emoji: "🥈" },
  { alto: 62, color: "#c07a3e", grad: "linear-gradient(180deg,#e8b07a 0%,#c07a3e 60%,#8a5227 100%)", emoji: "🥉" },
];

/** Los tres primeros del ranking como podio: 2.º a la izquierda, 1.º al centro (más alto), 3.º a la derecha.
 * `premios` (opcional) va indexado por puesto (0 = 1.º, 1 = 2.º, 2 = 3.º). */
export default function Podio({ items, premios }: { items: Item[]; premios?: (string | null)[] }) {
  const top = items.slice(0, 3);
  if (top.length === 0) return null;
  const orden = [1, 0, 2].filter((i) => top[i]);

  return (
    <div className="firma border-b border-line px-3 pb-0 pt-6 sm:px-8" style={{ ["--firma-color" as string]: "var(--gold)" }}>
      <div className="mx-auto flex max-w-[460px] items-end justify-center gap-2 sm:gap-4">
        {orden.map((pos) => {
          const it = top[pos];
          const m = MEDALLAS[pos];
          const nivel = nivelForPuntos(it.nivelPuntos ?? it.puntos).actual;
          const primero = pos === 0;
          return (
            <div key={it.member_id} className="flex min-w-0 flex-1 flex-col items-center">
              <ProfileLink id={it.member_id} className="flex min-w-0 flex-col items-center gap-1">
                <div className="relative tvos-relieve">
                  {primero && (
                    <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[22px] drop-shadow" aria-hidden="true">
                      👑
                    </span>
                  )}
                  <Avatar nombre={it.nombre} url={it.avatar_url} size={primero ? 68 : 54} />
                  <span className="absolute -bottom-1 -right-1 rounded-full bg-surface p-0.5 shadow">
                    <NivelEmblem nombre={nivel.nombre} size={primero ? 24 : 20} />
                  </span>
                </div>
                <span className="mt-1 max-w-full truncate text-[13px] font-semibold">{it.nombre.split(" ")[0]}</span>
              </ProfileLink>
              <span className="flex items-center gap-1">
                <span className="num text-[13px] font-bold" style={{ color: "var(--gold)" }}>
                  ⭐ <span className="num-enfoca">{it.puntos.toLocaleString("es-AR")}</span>
                </span>
                {!!it.cambio && (
                  <span
                    className={`text-[11px] font-bold ${it.cambio > 0 ? "text-success" : "text-danger"}`}
                    title={it.cambio > 0 ? `Subiste ${it.cambio} puesto${it.cambio === 1 ? "" : "s"}` : `Bajaste ${-it.cambio} puesto${it.cambio === -1 ? "" : "s"}`}
                  >
                    {it.cambio > 0 ? "▲" : "▼"}
                    {Math.abs(it.cambio)}
                  </span>
                )}
              </span>
              {premios?.[pos] && (
                <span className="mb-2 mt-1 max-w-full truncate rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold" title={premios[pos]!}>
                  🎁 {premios[pos]}
                </span>
              )}
              {!premios?.[pos] && <span className="mb-2" />}
              <div
                className="flex w-full items-start justify-center rounded-t-lg pt-2 text-[22px] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
                style={{ height: m.alto, background: m.grad }}
                aria-label={`Puesto ${pos + 1}`}
              >
                <span className="font-display font-bold text-black/55">{pos + 1}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
