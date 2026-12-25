import { defineConfig } from "vite";
import fs from "node:fs";
// Dependencies are served as plain ES modules (no discovery), so a new import by one worker never reloads the others.
export default defineConfig({
  base: "./",
  server: { hmr: false, watch: { ignored: ["**/shots/**", "**/research/**", "**/notes/**", "**/public/**", "**/assets/**"] } },
  optimizeDeps: { noDiscovery: true, include: [] },
  assetsInclude: ["**/*.hdr"],
  build: { target: "es2022", chunkSizeWarningLimit: 2000, assetsInlineLimit: 0, rollupOptions: { input: ["index.html", "play.html"] } },
});
