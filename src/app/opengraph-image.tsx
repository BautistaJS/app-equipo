import { ImageResponse } from "next/og";
import { readFileSync } from "fs";
import { join } from "path";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const markB64 = readFileSync(join(process.cwd(), "public/loading-mark.png")).toString("base64");
  const markSrc = `data:image/png;base64,${markB64}`;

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
          background: "linear-gradient(135deg, #0c1a15 0%, #0f2a22 55%, #0c1a15 100%)",
          position: "relative",
        }}
      >
        <svg
          viewBox="0 0 800 400"
          width="1200"
          height="400"
          preserveAspectRatio="none"
          style={{ position: "absolute", bottom: 0, left: 0, opacity: 0.14 }}
        >
          <path
            d="M0 320 L100 260 L200 300 L300 180 L400 220 L500 100 L600 160 L700 60 L800 120 L800 400 L0 400 Z"
            fill="#3fd59a"
          />
        </svg>
        <div
          style={{
            display: "flex",
            width: 132,
            height: 132,
            borderRadius: 32,
            background: "#1fae7e",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 40,
            boxShadow: "0 20px 60px rgba(31,174,126,0.4)",
          }}
        >
          <img src={markSrc} width={84} height={84} alt="" />
        </div>
        <div style={{ display: "flex", fontSize: 76, fontWeight: 700, color: "#f3faf6", letterSpacing: -2 }}>
          NEXT LEVEL
        </div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 30, color: "#a9b3aa" }}>
          Finanzas, clientes y equipo — todo en un lugar
        </div>
      </div>
    ),
    { ...size },
  );
}
