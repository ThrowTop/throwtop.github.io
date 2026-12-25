import { globSync } from "node:fs";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { highlightCode } from "./src/highlight-plugin.js";
import { prerender } from "./src/prerender-plugin.js";

// GitHub Pages redirects /ja11 to /ja11/ (and /beam) itself; the dev and preview servers do not.
const slashRedirect = (server) => {
  server.middlewares.use((req, res, next) => {
    const [path, query] = req.url.split("?");
    if (path !== "/ja11" && path !== "/beam") return next();
    res.writeHead(302, { Location: `${path}/${query ? `?${query}` : ""}` }).end();
  });
};

export default defineConfig({
  appType: "mpa",
  plugins: [tailwindcss(), highlightCode(), prerender(), { name: "slash-redirect", configureServer: slashRedirect, configurePreviewServer: slashRedirect }],
  // The signalling server of /beam: `bun run dev` in worker/.
  server: { proxy: { "/beam/signal": { target: "ws://localhost:8787", ws: true } } },
  preview: { proxy: { "/beam/signal": { target: "ws://localhost:8787", ws: true } } },
  build: {
    assetsDir: "assets",
    rollupOptions: {
      input: ["index.html", "404.html", "ja11/index.html", "beam/index.html", ...globSync("blog/*/index.html")],
      output: {
        assetFileNames: "assets/[name]-[hash]-site[extname]",
        chunkFileNames: "assets/[name]-[hash]-site.js",
        entryFileNames: "assets/[name]-[hash]-site.js",
      },
    },
    sourcemap: false,
  },
});
