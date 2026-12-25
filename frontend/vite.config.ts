import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  server: {
    proxy: {
      "/api": process.env.PROCURA_API_TARGET ?? "http://127.0.0.1:3001",
    },
  },
  plugins: [react(), tailwindcss()],
});
