"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Avatar from "./avatar";
import { Pencil } from "lucide-react";

export default function AvatarUpload({
  userId,
  nombre,
  url,
  size = 30,
  onUploaded,
  progreso = false,
}: {
  userId: string;
  nombre: string;
  url: string | null;
  size?: number;
  onUploaded: (url: string) => void;
  /** Suma el anillo de avance hacia el próximo nivel alrededor del avatar. */
  progreso?: boolean;
}) {
  const supabase = createClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError("Elegí una imagen.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("La imagen no puede pesar más de 5 MB.");
      if (fileInput.current) fileInput.current.value = "";
      return;
    }

    setUploading(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${userId}/avatar.${ext}`;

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

    await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);

    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    onUploaded(publicUrl);
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        disabled={uploading}
        className="group relative flex-none rounded-full"
        title="Cambiar foto de perfil"
        style={{ width: size, height: size }}
      >
        <Avatar nombre={nombre} url={url} size={size} userId={userId} progreso={progreso} blurUp={size >= 60} />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
          {uploading ? "…" : <Pencil size={Math.max(10, size * 0.35)} strokeWidth={2} />}
        </span>
      </button>
      <input ref={fileInput} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      {error && <p className="text-[11px] text-danger">{error}</p>}
    </div>
  );
}
