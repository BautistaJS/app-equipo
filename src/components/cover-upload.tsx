"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Camera } from "lucide-react";

/** Portada del perfil — mismo bucket "avatars" (ya con policies por carpeta de usuario), archivo "cover.*". */
export default function CoverUpload({
  userId,
  url,
  fallback,
  onUploaded,
}: {
  userId: string;
  url: string | null;
  /** Fondo cuando no hay foto (por defecto, el degradado de marca). */
  fallback?: string;
  onUploaded: (url: string) => void;
}) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargada, setCargada] = useState(false);

  // La imagen de fondo (CSS) no dispara onLoad — se precarga con un <img> oculto para
  // saber cuándo terminó y recién ahí sacarle el desenfoque inicial.
  useEffect(() => {
    setCargada(false);
    if (!url) return;
    const img = new Image();
    img.onload = () => setCargada(true);
    img.src = url;
    return () => {
      img.onload = null;
    };
  }, [url]);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError("Elegí una imagen.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("La imagen no puede pesar más de 6 MB.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    setUploading(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${userId}/cover.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, cacheControl: "3600" });

    if (uploadError) {
      setError("No pude subir la imagen. Probá de nuevo.");
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = `${data.publicUrl}?t=${Date.now()}`;

    await supabase.from("profiles").update({ cover_url: publicUrl }).eq("id", userId);

    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    onUploaded(publicUrl);
  }

  return (
    <div
      className="group relative h-28 w-full overflow-hidden rounded-t-xl sm:h-36"
      style={
        url
          ? {
              backgroundImage: `url(${url})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              filter: cargada ? "none" : "blur(14px)",
              transform: cargada ? "scale(1)" : "scale(1.08)",
              transition: "filter 0.5s ease, transform 0.5s ease",
            }
          : { background: fallback ?? "var(--brand-gradient)" }
      }
    >
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        disabled={uploading}
        className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100"
      >
        <Camera size={13} strokeWidth={2} />
        {uploading ? "Subiendo…" : "Cambiar portada"}
      </button>
      <input ref={fileInput} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      {error && (
        <p className="absolute inset-x-2 bottom-2 rounded bg-black/60 px-2 py-1 text-[11px] text-white">{error}</p>
      )}
    </div>
  );
}
