"use client";

import { useEffect, useState } from "react";
import { Plug } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/database.types";
import { fmtDateTime } from "@/lib/utils";
import { useToast } from "@/components/toast-provider";

type Estado = Database["public"]["Functions"]["exness_cred_estado"]["Returns"][number];

const PASOS = [
  "Entrá a tu Área Personal de partner de Exness y abrí «API Management».",
  "Creá una clave nueva. En permisos elegí solo Partnership → Read-only. Si pide IPs permitidas, dejalo vacío.",
  "Elegí que Exness genere las claves y copiá la API key y la clave privada (la privada se muestra una sola vez).",
  "En la misma pantalla, a la derecha, en «DNS Hostnames», copiá el host principal.",
  "Pegá los tres datos acá y tocá Conectar.",
];

/** Cada persona conecta su propia clave de Exness (solo lectura). */
export default function Conexion({ version, alCambiar }: { version: number; alCambiar: () => void }) {
  const notify = useToast();
  const [estado, setEstado] = useState<Estado | null | undefined>(undefined);
  const [apiKey, setApiKey] = useState("");
  const [secreto, setSecreto] = useState("");
  const [host, setHost] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    let vigente = true;
    createClient()
      .rpc("exness_cred_estado")
      .then(({ data, error: err }) => {
        if (vigente) setEstado(err ? null : (data?.[0] ?? null));
      });
    return () => {
      vigente = false;
    };
  }, [version, vuelta]);

  async function conectar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    try {
      const res = await fetch("/api/exness/conexion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, secreto, host }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) setError(json.error ?? "No se pudo conectar.");
      else {
        notify(`Conectado: ${json.clientes} clientes y ${json.cuentas} cuentas.`);
        setSecreto("");
        setAbierto(false);
      }
    } catch {
      setError("No se pudo conectar. Revisá tu internet.");
    }
    setVuelta((v) => v + 1);
    alCambiar();
    setOcupado(false);
  }

  async function desconectar() {
    if (!window.confirm("¿Desconectar tu clave de Exness? Dejás de recibir los datos de tu cuenta.")) return;
    setOcupado(true);
    const res = await fetch("/api/exness/conexion", { method: "DELETE" });
    notify(res.ok ? "Clave desconectada." : "No se pudo desconectar.", res.ok ? "success" : "error");
    setVuelta((v) => v + 1);
    alCambiar();
    setOcupado(false);
  }

  if (estado === undefined) return null;
  const formulario = !estado || abierto;

  return (
    <div className="mb-4 rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[15px] font-bold">
          <Plug size={17} className="text-accent" />
          {estado ? "Tu Exness está conectado" : "Conectá tu Exness"}
        </div>
        {estado && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setAbierto(!abierto)} className="btn-ghost text-[12px]">
              {abierto ? "Cancelar" : "Cambiar clave"}
            </button>
            <button type="button" onClick={desconectar} disabled={ocupado} className="btn-ghost text-[12px]">
              Desconectar
            </button>
          </div>
        )}
      </div>

      {estado && (
        <div className="mt-1 text-[12px] text-ink-faint">
          Clave terminada en {estado.api_key_final} ·{" "}
          {estado.ultima ? `última sincronización ${fmtDateTime(estado.ultima)} · ${estado.cuentas ?? 0} cuentas` : "todavía no se sincronizó"}
        </div>
      )}
      {estado?.error && <div className="mt-1 text-[12px] text-danger">La última sincronización falló: {estado.error}</div>}

      {formulario && (
        <form onSubmit={conectar} className="mt-3 flex flex-col gap-2">
          <ol className="mb-1 list-decimal pl-5 text-[13px] text-ink-soft">
            {PASOS.map((p) => (
              <li key={p} className="py-0.5">
                {p}
              </li>
            ))}
          </ol>
          <input value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API key" aria-label="API key" autoComplete="off" className="input w-full" required />
          <input
            type="password"
            value={secreto}
            onChange={(e) => setSecreto(e.target.value)}
            placeholder="Clave privada"
            aria-label="Clave privada"
            autoComplete="off"
            className="input w-full"
            required
          />
          <input value={host} onChange={(e) => setHost(e.target.value)} placeholder="Host (ej. api.exness.com)" aria-label="Host" autoComplete="off" className="input w-full" required />
          {error && <div className="text-[13px] text-danger">{error}</div>}
          <button type="submit" disabled={ocupado} className="btn-primary self-start text-[13px]">
            {ocupado ? "Conectando…" : "Conectar"}
          </button>
          <p className="text-[12px] text-ink-faint">La clave privada se guarda cifrada y nadie del equipo puede verla. La app solo lee datos.</p>
        </form>
      )}
    </div>
  );
}
