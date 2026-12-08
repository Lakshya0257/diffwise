import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      port: Number(env.WEB_PORT ?? 5173),
      proxy: {
        "/v1": { target: env.TRIPWIRE_API_URL ?? "http://localhost:8080", changeOrigin: true },
        "/health": { target: env.TRIPWIRE_API_URL ?? "http://localhost:8080", changeOrigin: true },
      },
    },
  };
});
