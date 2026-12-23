import { globSync } from "node:fs";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { highlightCode } from "./src/highlight-plugin.js";
import { prerender } from "./src/prerender-plugin.js";

// GitHub Pages redirects /ja11 to /ja11/ itself; the dev and preview servers do not.
const slashRedirect = (server) => {
  server.middlewares.use((req, res, next) => {
    const [path, query] = req.url.split("?");
    if (path !== "/ja11") return next();
    res.writeHead(302, { Location: `/ja11/${query ? `?${query}` : ""}` }).end();
  });
};

export default defineConfig({
  appType: "mpa",
  plugins: [tailwindcss(), highlightCode(), prerender(), { name: "slash-redirect", configureServer: slashRedirect, configurePreviewServer: slashRedirect }],
  build: {
    assetsDir: "assets",
    rollupOptions: {
      input: ["index.html", "404.html", "ja11/index.html", ...globSync("blog/*/index.html")],
      output: {
        assetFileNames: "assets/[name]-[hash]-site[extname]",
        chunkFileNames: "assets/[name]-[hash]-site.js",
        entryFileNames: "assets/[name]-[hash]-site.js",
      },
    },
    sourcemap: false,
  },
});
