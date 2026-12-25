import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Stable vendor chunk: React/Supabase/query code keeps its hash
        // (and the browser's immutable cache) across app-only deploys.
        manualChunks(id: string) {
          if (
            id.includes("node_modules/react") ||
            id.includes("node_modules/@supabase") ||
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
