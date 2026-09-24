import { ImageResponse } from "next/og";
import { readFileSync } from "fs";
import { join } from "path";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

/** Tarjeta cuadrada (para WhatsApp/Instagram) de un logro del equipo — mismo estilo
 * de marca que la imagen que se comparte al mandar el link de la app. */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const emoji = searchParams.get("emoji") || "🎉";
  const titulo = (searchParams.get("titulo") || "Logro desbloqueado").slice(0, 60);
  const texto = (searchParams.get("texto") || "").slice(0, 140);
  const dorado = searchParams.get("dorado") === "1";

  const markB64 = readFileSync(join(process.cwd(), "public/loading-mark.png")).toString("base64");
  const markSrc = `data:image/png;base64,${markB64}`;

  const acento = dorado ? "#f5c04a" : "#3fd59a";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(160deg, #0c1a15 0%, #0f2a22 55%, #0c1a15 100%)",
          position: "relative",
        }}
      >
        <svg
          viewBox="0 0 800 400"
          width="1080"
          height="380"
          preserveAspectRatio="none"
          style={{ position: "absolute", bottom: 0, left: 0, opacity: 0.07 }}
        >
          <path
            d="M0 210 L70 140 L150 190 L230 90 L320 170 L400 60 L480 150 L570 100 L650 180 L730 110 L800 160 L800 400 L0 400 Z"
            fill={acento}
          />
        </svg>
        <svg
          viewBox="0 0 800 400"
          width="1080"
          height="380"
          preserveAspectRatio="none"
          style={{ position: "absolute", bottom: 0, left: 0, opacity: 0.13 }}
        >
          <path
            d="M0 300 L90 240 L170 290 L260 210 L340 280 L430 220 L520 290 L610 230 L700 280 L800 250 L800 400 L0 400 Z"
            fill={acento}
          />
        </svg>

        <div
          style={{
            display: "flex",
            width: 190,
            height: 190,
            borderRadius: 48,
            background: `${acento}22`,
            border: `3px solid ${acento}`,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 48,
            fontSize: 100,
          }}
        >
          {emoji}
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 54,
            fontWeight: 700,
            color: "#f3faf6",
            textAlign: "center",
            lineHeight: 1.2,
            maxWidth: 880,
          }}
        >
          {titulo}
        </div>

        {texto && (
          <div
            style={{
              display: "flex",
              marginTop: 24,
              fontSize: 32,
              color: "#a9b3aa",
              textAlign: "center",
              lineHeight: 1.4,
              maxWidth: 820,
            }}
          >
            {texto}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 64 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse (satori) no renderiza al DOM, next/image no aplica acá */}
          <img src={markSrc} width={36} height={36} alt="" />
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: "#f3faf6", letterSpacing: -0.5 }}>
            NEXT LEVEL
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1080 },
  );
}
