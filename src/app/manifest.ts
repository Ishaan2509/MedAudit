import type { MetadataRoute } from "next";

// Makes MedAudit installable (served at /manifest.webmanifest).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MedAudit — Medical bill audit",
    short_name: "MedAudit",
    description: "Understand hospital charges and get evidence-backed guidance on your medical bill.",
    // Signed-out people are sent to sign-in; staff are sent on to their own dashboard.
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fffbf7",
    theme_color: "#164d40",
    lang: "en-IN",
    categories: ["medical", "finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New audit", url: "/new-audit" },
      { name: "My cases", url: "/cases" },
    ],
  };
}
