import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { pathToFileURL } from "node:url";

// The preview gateway is loaded from disk at runtime instead of being bundled
// into this config file. Bundling it would pull its runtime packages
// (parse5, postcss, ...) into `vite build` itself, so on hosted sandboxes such
// as Bolt.new or StackBlitz a not-yet-installed package breaks the whole build.
const gatewayEntry = `${pathToFileURL(path.resolve(__dirname, "server/vite-plugin.mjs")).href}?v=15`;

export default defineConfig(async () => {
  const { default: prooflyGateway } = (await import(gatewayEntry)) as { default: () => Plugin };
  return {
    plugins: [react(), tailwindcss(), prooflyGateway()],
    // Hosted sandboxes serve the app from generated hostnames (and sometimes a
    // raw IP), which Vite's host check would otherwise reject with
    // "Blocked request. This host is not allowed.".
    server: { host: true, port: 5173, allowedHosts: true },
    preview: { host: true, port: 5173, allowedHosts: true },
    resolve: {
      alias: { "@": path.resolve(__dirname, "./src") },
    },
    build: {
      rollupOptions: {
        output: {
          // Stable vendor chunks stay cached across deployments of app code.
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            if (/node_modules\/(?:react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return "vendor-react";
            if (id.includes("@supabase")) return "vendor-supabase";
            return undefined;
          },
        },
      },
    },
  };
});
