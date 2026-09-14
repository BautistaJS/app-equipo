import { initials } from "@/lib/utils";

export default function Avatar({
  nombre,
  url,
  size = 30,
}: {
  nombre: string;
  url?: string | null;
  size?: number;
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
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full bg-accent-soft font-display font-bold text-accent"
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.4) }}
    >
      {initials(nombre)}
    </span>
  );
}
