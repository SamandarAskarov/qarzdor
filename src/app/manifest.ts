import type { MetadataRoute } from "next";

/** Web app manifest: makes QARZDOR installable and is what an Android APK (TWA) wraps. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "QARZDOR — qarzdorlikni nazorat qilish",
    short_name: "QARZDOR",
    description: "Mijozlaringiz qarzini, toʻlovlarini va muddati oʻtgan summalarni bitta tizimda boshqaring.",
    lang: "uz",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0f1a33",
    theme_color: "#0f1a33",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
