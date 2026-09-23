import Link from "next/link";

type Props = {
  sinCalificar: number;
  totalClientes: number;
  clientesNuevosMes: number;
  equipoInactivo: { member_id: string; nombre: string }[];
  actividadSemanaActual: number;
};

type Sugerencia = { titulo: string; emoji: string; texto: string; recompensa: string; href: string; cta: string };

/** Una sola misión hecha a medida del patrón de cada persona (no genérica como el
 * Centro de misiones), calculada en el momento a partir de sus propios datos. */
export default function MisionPersonalizada({
  sinCalificar,
  totalClientes,
  clientesNuevosMes,
  equipoInactivo,
  actividadSemanaActual,
}: Props) {
  const sugerencia: Sugerencia = (() => {
    if (equipoInactivo.length > 0) {
      const n = Math.min(equipoInactivo.length, 3);
      const nombres = equipoInactivo.slice(0, n).map((r) => r.nombre.split(" ")[0]);
      return {
        titulo: "Misión de liderazgo",
        emoji: "👥",
        texto: `Activá a ${nombres.join(", ")}${equipoInactivo.length > n ? ` y ${equipoInactivo.length - n} más` : ""} esta semana.`,
        recompensa: "Cada uno que vuelva a estar activo suma puntos para vos y para tu equipo.",
        href: `/dashboard/perfil/${equipoInactivo[0].member_id}`,
        cta: `Ver a ${equipoInactivo[0].nombre.split(" ")[0]}`,
      };
    }
    if (totalClientes >= 5 && sinCalificar / totalClientes >= 0.4) {
      const n = Math.min(sinCalificar, 5);
      return {
        titulo: "Misión personalizada",
        emoji: "🎯",
        texto: `Reactivá ${n} cliente${n === 1 ? "" : "s"} sin calificar esta semana.`,
        recompensa: `+${n * 10} puntos si los calificás.`,
        href: "/dashboard/clientes",
        cta: "Ver clientes",
      };
    }
    if (clientesNuevosMes < 2) {
      return {
        titulo: "Misión personalizada",
        emoji: "🚀",
        texto: "Conseguí 3 clientes nuevos esta semana.",
        recompensa: "Más candidatos para calificar y seguir sumando puntos.",
        href: "/dashboard/clientes",
        cta: "Cargar cliente",
      };
    }
    return {
      titulo: "Misión personalizada",
      emoji: "🔥",
      texto: `Sumá ${Math.max(1, 3 - actividadSemanaActual % 3)} actividad${Math.max(1, 3 - (actividadSemanaActual % 3)) === 1 ? "" : "es"} hoy para no perder tu ritmo.`,
      recompensa: "Suma a tu racha y a tus puntos del mes.",
      href: "#plan-de-hoy",
      cta: "Ver plan de hoy",
    };
  })();

  return (
    <div className="mb-5 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{sugerencia.titulo}</div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold">
            {sugerencia.emoji} {sugerencia.texto}
          </div>
          <div className="mt-0.5 text-[12px] text-ink-soft">{sugerencia.recompensa}</div>
        </div>
        <Link href={sugerencia.href} className="btn-ghost flex-none">
          {sugerencia.cta} →
        </Link>
      </div>
    </div>
  );
}
