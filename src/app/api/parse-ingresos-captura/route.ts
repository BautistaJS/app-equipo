import { NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_BYTES = 8 * 1024 * 1024;

function buildPrompt(tipoForzado: "spread" | "cpa" | null) {
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const contextoTipo = tipoForzado
    ? `El usuario ya te confirmó que ESTA CAPTURA ES DE "${tipoForzado.toUpperCase()}" — es decir, todos los valores que encuentres son de ese tipo, aunque la imagen solo muestre meses y números sin decir "Spread" o "CPA" en ningún lado. Usá "tipo": "${tipoForzado}" en todos los objetos que devuelvas.`
    : `La imagen puede mostrar "Spread" y/o "CPA" — identificá el tipo de cada valor por la fila/columna/etiqueta donde aparece. Si la imagen NO aclara en ningún lado cuál de los dos es, no adivines: devolvé un array vacío [].`;

  return `Esta imagen es una captura de pantalla (por ejemplo del panel de un broker como Exness) que muestra ingresos por referidos del usuario, organizados por mes. Puede venir como una tabla, un listado, o tarjetas con totales. Los montos pueden estar en pesos argentinos (ARS) o en dólares (USD).

${contextoTipo}

Extraé TODOS los valores de ingreso que encuentres y devolvé ÚNICAMENTE un array JSON, sin texto adicional, sin markdown, con este formato exacto:

[{"tipo": "spread" | "cpa", "mes": "YYYY-MM", "moneda": "ARS" | "USD", "monto": number}]

Reglas:
- "mes": si el mes aparece sin año (ej. "Marzo"), asumí el año más lógico: hoy es ${mesActual}/${anioActual}, así que si ese mes es POSTERIOR al mes actual asumí el año pasado (${anioActual - 1}); si no, asumí este año (${anioActual}).
- "moneda": detectá el símbolo o texto ($ usualmente ARS salvo que diga USD/U$S/dólares).
- "monto": número plano, sin separadores de miles ni símbolo de moneda (usá punto decimal).
- Si un mismo mes tiene spread Y cpa, devolvé dos objetos separados.
- Si no podés leer ningún valor con confianza, devolvé un array vacío [].
- No inventes datos que no estén en la imagen.`;
}

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Falta configurar ANTHROPIC_API_KEY en el servidor." },
      { status: 500 },
    );
  }

  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No llegó ninguna imagen." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "La imagen es muy pesada (máx. 8MB)." }, { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "El archivo tiene que ser una imagen." }, { status: 400 });
  }
  const tipoRaw = form.get("tipo");
  const tipoForzado = tipoRaw === "spread" || tipoRaw === "cpa" ? tipoRaw : null;

  const buffer = Buffer.from(await file.arrayBuffer());
  const base64 = buffer.toString("base64");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 2048,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: file.type, data: base64 } },
            { type: "text", text: buildPrompt(tipoForzado) },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return NextResponse.json(
      { error: `No pude leer la imagen (error del servicio de reconocimiento): ${detail.slice(0, 200)}` },
      { status: 502 },
    );
  }

  const data = await res.json();
  const text: string = data?.content?.[0]?.text ?? "";
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    return NextResponse.json({ rows: [] });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    return NextResponse.json({ rows: [] });
  }

  if (!Array.isArray(parsed)) return NextResponse.json({ rows: [] });

  const rows = parsed
    .map((r) => {
      if (typeof r !== "object" || r === null) return null;
      const o = r as Record<string, unknown>;
      const tipo = tipoForzado ?? (o.tipo === "cpa" ? "cpa" : o.tipo === "spread" ? "spread" : null);
      const mes = typeof o.mes === "string" && /^\d{4}-\d{2}$/.test(o.mes) ? o.mes : null;
      const moneda = o.moneda === "USD" ? "USD" : "ARS";
      const monto = typeof o.monto === "number" ? o.monto : Number(o.monto);
      if (!tipo || !mes || !monto || Number.isNaN(monto)) return null;
      return { tipo, mes, moneda, monto: String(monto) };
    })
    .filter((r): r is { tipo: "spread" | "cpa"; mes: string; moneda: "ARS" | "USD"; monto: string } => r !== null);

  return NextResponse.json({ rows });
}
