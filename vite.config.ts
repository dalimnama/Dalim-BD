import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Stable vendor chunk: React/query code keeps its hash (and
        // the browser's immutable cache) across app-only deploys.
        // Supabase is deliberately NOT here: it is dynamically
        // imported for auth only, so it stays in its own lazy chunk
        // that logged-out visitors never download.
        manualChunks(id: string) {
          if (
            id.includes("node_modules/react") ||
            id.includes("node_modules/@tanstack")
          ) {
            return "vendor";
          }
          return undefined;
        },
      },
    },
  },
});
