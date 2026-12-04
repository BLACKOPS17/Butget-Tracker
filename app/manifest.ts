import type { MetadataRoute } from "next";

/**
 * Web App Manifest served by Next.js at /manifest.webmanifest so Android/iOS/Desktop
 * browsers can install Budget Tracker as a standalone PWA.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Budget Tracker",
    short_name: "Budget",
    description:
      "Private monthly budget tracker stored in your own Google Drive.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#059669",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
