import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const BUILD_VERSION = `${process.env.GITHUB_SHA?.slice(0, 7) ?? "local"}-${Date.now().toString(36)}`;

export default defineConfig({
  plugins: [
    react(),
    {
      name: "emit-version-json",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({ version: BUILD_VERSION }),
        });
      },
    },
  ],
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
  },
});
