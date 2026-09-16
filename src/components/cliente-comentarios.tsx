"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Avatar from "@/components/avatar";

type Comentario = {
  id: string;
  mensaje: string;
  created_at: string;
  owner_id: string;
  profiles: { nombre: string; avatar_url: string | null } | null;
};

function fmtHora(iso: string) {
  return new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Comentarios de todo el equipo sobre un cliente, para coordinar sin salir de la app. */
export default function ClienteComentarios({ clienteId, userId }: { clienteId: string; userId: string | null }) {
  const supabase = createClient();
  const [items, setItems] = useState<Comentario[]>([]);
  const [loading, setLoading] = useState(true);
  const [texto, setTexto] = useState("");
  const [sending, setSending] = useState(false);

  async function load() {
    const { data } = await supabase
      .from("cliente_comentarios")
      .select("id, mensaje, created_at, owner_id, profiles(nombre, avatar_url)")
      .eq("cliente_id", clienteId)
      .order("created_at", { ascending: true });
    setItems((data as unknown as Comentario[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !texto.trim()) return;
    setSending(true);
    await supabase.from("cliente_comentarios").insert({
      cliente_id: clienteId,
      owner_id: userId,
      mensaje: texto.trim(),
    });
    setTexto("");
    setSending(false);
    load();
  }

  async function eliminar(id: string) {
    setItems((prev) => prev.filter((c) => c.id !== id));
    await supabase.from("cliente_comentarios").delete().eq("id", id);
  }

  return (
    <div className="rounded-lg border border-line">
      <div className="max-h-[220px] overflow-y-auto p-3">
        {loading ? (
          <p className="text-[12px] text-ink-faint">Cargando…</p>
        ) : items.length === 0 ? (
          <p className="text-[12px] text-ink-faint">Sin comentarios todavía — coordiná con el equipo acá.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {items.map((c) => (
              <div key={c.id} className="flex items-start gap-2">
                <Avatar nombre={c.profiles?.nombre ?? "?"} url={c.profiles?.avatar_url ?? null} size={22} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[12px] font-semibold">{c.profiles?.nombre ?? "Alguien"}</span>
                    <span className="text-[10.5px] text-ink-faint">{fmtHora(c.created_at)}</span>
                  </div>
                  <p className="break-words text-[12.5px] text-ink-soft">{c.mensaje}</p>
                </div>
                {c.owner_id === userId && (
                  <button
                    onClick={() => eliminar(c.id)}
                    className="flex-none text-[11px] text-ink-faint hover:text-danger"
                    title="Eliminar comentario"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <form onSubmit={enviar} className="flex items-center gap-2 border-t border-line p-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escribir un comentario…"
          className="input flex-1"
        />
        <button type="submit" disabled={sending || !texto.trim()} className="btn-primary disabled:opacity-50">
          Enviar
        </button>
      </form>
    </div>
  );
}
