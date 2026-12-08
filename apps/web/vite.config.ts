import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.TRIPWIRE_API_URL ?? "http://localhost:8080";
  const proxy = {
    "/v1": { target, changeOrigin: true },
    "/health": { target, changeOrigin: true },
  };
  return {
    plugins: [react()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: { port: Number(env.WEB_PORT ?? 5173), proxy },
    preview: { port: Number(env.WEB_PORT ?? 4173), host: true, proxy },
  };
});
