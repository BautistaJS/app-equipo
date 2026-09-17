import Link from "next/link";

/** Envuelve un nombre (o avatar+nombre) para que lleve al perfil público de esa persona. */
export default function ProfileLink({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={`/dashboard/perfil/${id}`} className={`transition hover:opacity-70 ${className ?? ""}`}>
      {children}
    </Link>
  );
}
