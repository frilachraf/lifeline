import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  // The tests enter their own server, so their build must not have one from .env.local.
  envDir: mode === "test" ? false : undefined,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  // The window is always the same recent Chromium on Windows.
  build: { target: "chrome120", chunkSizeWarningLimit: 1500 },
}));
