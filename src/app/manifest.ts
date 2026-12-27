import type { MetadataRoute } from "next";

/** What a phone needs to put the app on the Home Screen and open it without browser buttons. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Pace & Plates",
    description: "A personal training log.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f4ee",
    theme_color: "#f5f4ee",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
