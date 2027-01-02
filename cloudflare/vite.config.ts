import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/* The app source uses Bun import attributes in two places:
 *   import src from "./nmt-worker.js" with { type: "text" };
 *   import url from "./assets/nmt/ort-wasm-asyncify-0.bin" with { type: "file" };
 * Vite's equivalents are the ?raw and ?url queries. This plugin
 * rewrites those imports at build time so the application source
 * stays byte-identical with the Muse space version. */
function bunImportAttributes(): Plugin {
  return {
    name: "bun-import-attributes",
    enforce: "pre",
    transform(code, id) {
      if (!/\.(ts|tsx|js|jsx)$/.test(id)) return null;
      if (!code.includes('with { type:')) return null;
      const rewritten = code.replace(
        /(\bfrom\s*["'])([^"']+)(["'])\s*with\s*\{\s*type:\s*"(text|file)"\s*\}/g,
        (_m, pre: string, path: string, post: string, kind: string) =>
          `${pre}${path}${kind === "text" ? "?raw" : "?url"}${post}`,
      );
      return rewritten === code ? null : { code: rewritten, map: null };
    },
  };
}

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here("./client"),
  publicDir: here("./cloudflare/public"),
  plugins: [bunImportAttributes(), react()],
  build: {
    outDir: here("./dist"),
    emptyOutDir: true,
    // Never inline lesson audio / illustrations / dictionaries as
    // base64: they ship as separate cacheable asset files.
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 8192,
  },
  server: {
    // `npm run dev:client` only: API calls go to `wrangler dev`.
    proxy: { "/api": "http://localhost:8787" },
  },
});
