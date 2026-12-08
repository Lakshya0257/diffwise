import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  clean: true,
  sourcemap: false,
  outDir: "dist",
  target: "node22",
  platform: "node",
  splitting: false,
  minify: false,
  noExternal: ["ai-caller", "change-lib", "crawler-lib", "engine", "mcp-tools", "utils"],
  banner: { js: "#!/usr/bin/env node" },
});
