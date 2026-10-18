import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import prooflyGateway from "./server/vite-plugin.mjs";

export default defineConfig({
  plugins: [react(), tailwindcss(), prooflyGateway()],
  server: { host: true },
  preview: { host: true },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
