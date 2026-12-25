import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import electron from "vite-plugin-electron/simple";

export default defineConfig(({ mode }) => ({
  // Relative base so the production build works from file:// inside Electron.
  base: "./",
  plugins: [
    react(),
    // `npm run dev:web` serves the page alone, for a browser
    mode !== "web" && electron({
      main: {
        entry: "electron/main.ts",
        // packed as it is, with its own dependencies
        vite: { build: { rolldownOptions: { external: ["electron-updater"] } } },
      },
      preload: {
        input: "electron/preload.ts",
        // a sandboxed preload script cannot be an ES module
        vite: { build: { rolldownOptions: { output: { format: "cjs", entryFileNames: "[name].cjs" } } } },
      },
    }),
  ],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
}));
