import { initials } from "@/lib/utils";

export type AvatarFrame = "streak" | "leader" | null;

function frameStyle(frame: AvatarFrame) {
  if (frame === "leader") return { boxShadow: "0 0 0 2.5px var(--surface), 0 0 0 4.5px #f5a524" };
  if (frame === "streak") return { boxShadow: "0 0 0 2.5px var(--surface), 0 0 0 4px var(--accent)" };
  return {};
}

export default function Avatar({
  nombre,
  url,
  size = 30,
  frame = null,
}: {
  nombre: string;
  url?: string | null;
  size?: number;
  /** "streak" (racha activa, 3+ días) o "leader" (líder del ranking del mes). */
  frame?: AvatarFrame;
}) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are user-uploaded Supabase Storage links, not local assets
      <img
        src={url}
        alt={nombre}
        width={size}
        height={size}
        className="flex-none rounded-full object-cover"
        style={{ width: size, height: size, ...frameStyle(frame) }}
      />
    );
  }
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full bg-accent-soft font-display font-bold text-accent"
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.4), ...frameStyle(frame) }}
    >
      {initials(nombre)}
    </span>
  );
}
