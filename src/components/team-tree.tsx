import type { TeamCommissionRow } from "@/lib/database.types";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import EmptyState from "@/components/empty-state";
import ScrollFade from "@/components/scroll-fade";
import { fmtMoney } from "@/lib/utils";

type Node = TeamCommissionRow & { children: Node[] };
type Pos = { node: Node; x: number; y: number; parentX: number; parentY: number };

const SLOT_W = 108;
const ROW_H = 92;
const PAD_X = 54;
const PAD_TOP = 40;

function buildTree(rows: TeamCommissionRow[], rootId: string): Node[] {
  const byParent = new Map<string, TeamCommissionRow[]>();
  rows.forEach((r) => {
    const key = r.referred_by ?? "";
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(r);
  });
  function attach(parentId: string): Node[] {
    return (byParent.get(parentId) ?? [])
      .slice()
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((r) => ({ ...r, children: attach(r.member_id) }));
  }
  return attach(rootId);
}

/** Asigna una posición X a cada nodo: las hojas se numeran de izquierda a derecha,
 * y cada padre queda centrado sobre el promedio de sus hijos — el mismo método
 * que usa cualquier diagrama de árbol genealógico. */
function asignarX(node: Node, xRef: { next: number }, xPorId: Map<string, number>): number {
  let x: number;
  if (node.children.length === 0) {
    x = xRef.next;
    xRef.next += 1;
  } else {
    const xs = node.children.map((c) => asignarX(c, xRef, xPorId));
    x = (xs[0] + xs[xs.length - 1]) / 2;
  }
  xPorId.set(node.member_id, x);
  return x;
}

function aplanar(nodes: Node[], depth: number, xPorId: Map<string, number>, padreX: number, padreY: number, out: Pos[]) {
  for (const n of nodes) {
    const x = xPorId.get(n.member_id)!;
    const y = depth;
    out.push({ node: n, x, y, parentX: padreX, parentY: padreY });
    aplanar(n.children, depth + 1, xPorId, x, y, out);
  }
}

function TreeMap({ tree, avatars, rootNombre, rootAvatar }: { tree: Node[]; avatars: Record<string, string | null>; rootNombre: string; rootAvatar: string | null }) {
  const xRef = { next: 0 };
  const xPorId = new Map<string, number>();
  tree.forEach((n) => asignarX(n, xRef, xPorId));
  const xsRaiz = tree.map((n) => xPorId.get(n.member_id)!);
  const raizX = (xsRaiz[0] + xsRaiz[xsRaiz.length - 1]) / 2;

  const posiciones: Pos[] = [];
  aplanar(tree, 1, xPorId, raizX, 0, posiciones);

  const maxX = Math.max(0, xRef.next - 1);
  const maxY = Math.max(1, ...posiciones.map((p) => p.y));
  const width = PAD_X * 2 + maxX * SLOT_W;
  const height = PAD_TOP + (maxY + 1) * ROW_H;
  const cx = (x: number) => PAD_X + x * SLOT_W;
  const cy = (y: number) => PAD_TOP + y * ROW_H;

  return (
    <ScrollFade>
      <div className="relative" style={{ width, height }}>
        <svg width={width} height={height} className="absolute inset-0" aria-hidden="true">
          {posiciones.map((p) => {
            const x1 = cx(p.parentX);
            const y1 = cy(p.parentY) + 24;
            const x2 = cx(p.x);
            const y2 = cy(p.y) - 24;
            const midY = (y1 + y2) / 2;
            return (
              <path
                key={p.node.member_id}
                d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                fill="none"
                stroke="var(--line)"
                strokeWidth="2"
              />
            );
          })}
        </svg>

        <div className="absolute flex flex-col items-center gap-1" style={{ left: cx(raizX) - 44, top: cy(0) - 24, width: 88 }}>
          <span className="rounded-full border-2 border-accent p-0.5">
            <Avatar nombre={rootNombre} url={rootAvatar} size={40} />
          </span>
          <span className="max-w-[88px] truncate text-center text-[11.5px] font-bold text-accent">{rootNombre.split(" ")[0]} (vos)</span>
        </div>

        {posiciones.map((p) => (
          <ProfileLink
            key={p.node.member_id}
            id={p.node.member_id}
            className="absolute flex flex-col items-center gap-1"
            style={{ left: cx(p.x) - 44, top: cy(p.y) - 24, width: 88 } as React.CSSProperties}
          >
            <Avatar nombre={p.node.nombre} url={avatars[p.node.member_id] ?? null} size={40} />
            <span className="max-w-[88px] truncate text-center text-[11.5px] font-semibold">{p.node.nombre.split(" ")[0]}</span>
            <span className="text-[10px] text-ink-faint">{p.node.qualified_count} calif. · US${fmtMoney(p.node.monto)}</span>
          </ProfileLink>
        ))}
      </div>
    </ScrollFade>
  );
}

/** Árbol genealógico del equipo (quién invitó a quién) como mapa conectado: cada
 * persona es un nodo con su avatar, unido a quien invitó por una línea curva. */
export default function TeamTree({
  rootId,
  rootNombre,
  rootAvatar = null,
  rows,
  avatars = {},
}: {
  rootId: string;
  rootNombre: string;
  rootAvatar?: string | null;
  rows: TeamCommissionRow[];
  avatars?: Record<string, string | null>;
}) {
  const tree = buildTree(rows, rootId);
  if (tree.length === 0) {
    return (
      <EmptyState
        variant="people"
        title="Todavía no tenés indirectos"
        subtitle="Cuando alguien se registre con tu invitación, aparece acá."
      />
    );
  }
  return <TreeMap tree={tree} avatars={avatars} rootNombre={rootNombre} rootAvatar={rootAvatar} />;
}
