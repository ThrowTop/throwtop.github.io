import { globSync } from "node:fs";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  appType: "mpa",
  plugins: [tailwindcss()],
  build: {
    assetsDir: "assets",
    rollupOptions: {
      input: ["index.html", "404.html", ...globSync("blog/*/index.html")],
      output: {
        assetFileNames: "assets/[name]-[hash]-site[extname]",
        chunkFileNames: "assets/[name]-[hash]-site.js",
        entryFileNames: "assets/[name]-[hash]-site.js",
      },
    },
    sourcemap: false,
  },
});
