import type { TeamCommissionRow } from "@/lib/database.types";
import Avatar from "@/components/avatar";
import ProfileLink from "@/components/profile-link";
import EmptyState from "@/components/empty-state";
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

function TreeNode({ node, avatars }: { node: Node; avatars: Record<string, string | null> }) {
  return (
    <li className="relative pl-5">
      <span className="absolute left-0 top-[19px] h-px w-4 bg-line" />
      <ProfileLink
        id={node.member_id}
        className="my-1.5 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5"
      >
        <Avatar nombre={node.nombre} url={avatars[node.member_id] ?? null} size={22} />
        <div>
          <div className="text-[12.5px] font-semibold leading-tight">{node.nombre}</div>
          <div className="text-[10.5px] leading-tight text-ink-faint">
            Nivel {node.depth} · {node.qualified_count} calif. · US${fmtMoney(node.monto)}
          </div>
        </div>
      </ProfileLink>
      {node.children.length > 0 && (
        <ul className="ml-2.5 flex flex-col border-l border-line pl-0">
          {node.children.map((c) => (
            <TreeNode key={c.member_id} node={c} avatars={avatars} />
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
  return (
    <div className="overflow-x-auto">
      <div className="inline-flex items-center gap-2 rounded-lg border-2 border-accent bg-accent-soft px-3 py-2">
        <Avatar nombre={rootNombre} url={rootAvatar} size={26} />
        <div className="text-[13px] font-semibold text-accent">{rootNombre} (vos)</div>
      </div>
      {tree.length === 0 ? (
        <EmptyState variant="people" title="Todavía no tenés indirectos" subtitle="Cuando alguien se registre con tu invitación, aparece acá." />
      ) : (
        <ul className="ml-3 mt-1 flex flex-col border-l border-line pl-0">
          {tree.map((n) => (
            <TreeNode key={n.member_id} node={n} avatars={avatars} />
          ))}
        </ul>
      )}
    </div>
  );
}
