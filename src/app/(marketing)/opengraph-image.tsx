import { ImageResponse } from "next/og";

export const alt = "MedAudit: your medical bill deserves a second look.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social preview image, generated at build time (no image asset to ship). */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#F5F4EF", padding: "72px 80px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: "#164E40", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 36, fontWeight: 800 }}>M</div>
          <div style={{ fontSize: 40, fontWeight: 700, color: "#164E40" }}>MedAudit</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 76, fontWeight: 800, color: "#1F2A27", lineHeight: 1.05, maxWidth: 900 }}>Your medical bill deserves a second look.</div>
          <div style={{ marginTop: 28, fontSize: 32, color: "#56635E", maxWidth: 900 }}>Evidence-backed hospital bill reviews for patients in India.</div>
        </div>
        <div style={{ display: "flex", height: 14, borderRadius: 7, background: "#DCE9DF" }} />
      </div>
    ),
    size,
  );
}
