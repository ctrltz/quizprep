import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/
  base: "/quizprep/",
  plugins: [
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Leben in Deutschland – Übung",
        short_name: "LiD Übung",
        description: "Fragen zum Test „Leben in Deutschland“ üben",
        lang: "de",
        start_url: ".",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#1f2937",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // app shell, catalogue (bundled into JS) and every question image
        globPatterns: ["**/*.{js,css,html,svg,png,webp}"],
      },
    }),
  ],
});
