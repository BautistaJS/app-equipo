import type { TeamCommissionRow } from "@/lib/database.types";
import Avatar from "@/components/avatar";
import { fmtMoney } from "@/lib/utils";

type Node = TeamCommissionRow & { children: Node[] };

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

function TreeNode({ node }: { node: Node }) {
  return (
    <li className="relative pl-5">
      <span className="absolute left-0 top-[19px] h-px w-4 bg-line" />
      <div className="my-1.5 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5">
        <Avatar nombre={node.nombre} url={null} size={22} />
        <div>
          <div className="text-[12.5px] font-semibold leading-tight">{node.nombre}</div>
          <div className="text-[10.5px] leading-tight text-ink-faint">
            Nivel {node.depth} · {node.qualified_count} calif. · US${fmtMoney(node.monto)}
          </div>
        </div>
      </div>
      {node.children.length > 0 && (
        <ul className="ml-2.5 flex flex-col border-l border-line pl-0">
          {node.children.map((c) => (
            <TreeNode key={c.member_id} node={c} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Árbol genealógico del equipo (quién invitó a quién), a partir de la red del usuario actual. */
export default function TeamTree({
  rootId,
  rootNombre,
  rows,
}: {
  rootId: string;
  rootNombre: string;
  rows: TeamCommissionRow[];
}) {
  const tree = buildTree(rows, rootId);
  return (
    <div className="overflow-x-auto">
      <div className="inline-flex items-center gap-2 rounded-lg border-2 border-accent bg-accent-soft px-3 py-2">
        <Avatar nombre={rootNombre} url={null} size={26} />
        <div className="text-[13px] font-semibold text-accent">{rootNombre} (vos)</div>
      </div>
      {tree.length === 0 ? (
        <p className="mt-3 text-[13px] text-ink-faint">Todavía no tenés indirectos para mostrar en el árbol.</p>
      ) : (
        <ul className="ml-3 mt-1 flex flex-col border-l border-line pl-0">
          {tree.map((n) => (
            <TreeNode key={n.member_id} node={n} />
          ))}
        </ul>
      )}
    </div>
  );
}
