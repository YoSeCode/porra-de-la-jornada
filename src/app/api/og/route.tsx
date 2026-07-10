import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get("title") ?? "Porra de la Jornada";
  const subtitle = searchParams.get("subtitle") ?? "Predicciones deportivas";
  const type = searchParams.get("type") ?? "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #0f1117 0%, #1a1d27 50%, #0f1117 100%)",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Background decoration */}
        <div style={{
          position: "absolute",
          top: "0",
          left: "0",
          right: "0",
          bottom: "0",
          background: "radial-gradient(circle at 20% 50%, rgba(249,115,22,0.15) 0%, transparent 60%)",
        }} />

        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "24px" }}>
          <div style={{
            width: "64px",
            height: "64px",
            background: "rgba(249,115,22,0.2)",
            borderRadius: "16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "32px",
          }}>🏆</div>
          <span style={{ color: "#f97316", fontSize: "28px", fontWeight: "800" }}>
            Porra de la Jornada
          </span>
        </div>

        {/* Type badge */}
        {type && (
          <div style={{
            background: "rgba(249,115,22,0.15)",
            border: "1px solid rgba(249,115,22,0.3)",
            borderRadius: "999px",
            padding: "6px 16px",
            color: "#f97316",
            fontSize: "14px",
            fontWeight: "600",
            marginBottom: "16px",
          }}>
            {type === "SURVIVOR" ? "⚡ Supervivencia" : "⭐ Marcador Exacto"}
          </div>
        )}

        {/* Title */}
        <h1 style={{
          color: "white",
          fontSize: "52px",
          fontWeight: "800",
          textAlign: "center",
          margin: "0 0 16px 0",
          maxWidth: "900px",
          lineHeight: "1.2",
        }}>
          {title}
        </h1>

        {/* Subtitle */}
        <p style={{
          color: "#9ca3af",
          fontSize: "24px",
          margin: "0",
          textAlign: "center",
        }}>
          {subtitle}
        </p>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
