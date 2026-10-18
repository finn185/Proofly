import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import prooflyGateway from "./server/vite-plugin.mjs";

export default defineConfig({
  plugins: [react(), tailwindcss(), prooflyGateway()],
  server: { host: "127.0.0.1" },
  preview: { host: "127.0.0.1" },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
