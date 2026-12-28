import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME} — rebuild your consistency`,
    short_name: APP_NAME,
    description: "The habit tracker that feels like a premium spreadsheet.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#fff1ee",
    theme_color: "#ffb6ad",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
    ],
  };
}
